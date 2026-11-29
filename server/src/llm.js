// One door to the language model: OpenAI, Grok (xAI), DeepSeek or Claude, whichever key is
// configured (in the environment, or saved from the Settings page). Every
// feature asks for a structured answer (a zod schema), so the provider is
// interchangeable.
import { aiConfig } from './settings.js'
import { breaker } from './resilience.js'

export const llmEnabled = () => Boolean(aiConfig())
export const llmProvider = () => aiConfig()?.provider ?? null

const DEFAULT_MODEL = { openai: 'gpt-5.5', anthropic: 'claude-opus-5-5', deepseek: 'deepseek-chat' }
const BASE_URL = { xai: 'https://api.x.ai/v1', deepseek: 'https://api.deepseek.com' }

const clients = new Map() // provider+key → client

// Grok model names change often; without one set in Settings, the newest
// general Grok text model the key can use is picked (once per process).
let xaiModelPromise = null
function xaiModel(client) {
  xaiModelPromise ??= client.models.list().then((page) => {
    const ids = (page.data ?? []).map((m) => m.id).filter((id) => /^grok-\d/.test(id) && !/image|vision|imagine|video|code|mini/.test(id))
    const version = (id) => id.match(/^grok-(\d+(?:\.\d+)?)/)?.[1] ?? '0'
    ids.sort((a, b) => Number(version(b)) - Number(version(a)) || a.length - b.length)
    return ids[0] ?? 'grok-4'
  }).catch((err) => { xaiModelPromise = null; throw err })
  return xaiModelPromise
}

async function clientFor(config) {
  const id = `${config.provider}:${config.key.slice(-8)}`
  if (clients.has(id)) return clients.get(id)
  let client
  if (config.provider === 'openai') {
    const { default: OpenAI } = await import('openai')
    client = new OpenAI({ apiKey: config.key, timeout: 30000, maxRetries: 1 })
  } else if (BASE_URL[config.provider]) {
    // xAI and DeepSeek speak the OpenAI protocol at their own address.
    const { default: OpenAI } = await import('openai')
    client = new OpenAI({ apiKey: config.key, baseURL: BASE_URL[config.provider], timeout: 30000, maxRetries: 1 })
  } else {
    const { default: Anthropic } = await import('@anthropic-ai/sdk')
    client = new Anthropic({ apiKey: config.key, timeout: 30000, maxRetries: 1 })
  }
  clients.set(id, client)
  return client
}

// Returns the parsed object matching `schema`, or null.
// `effort` ('low' | 'medium' | 'high') asks an OpenAI reasoning model to
// think less for quick yes/no checks; the token cap has to leave room for
// that thinking too, or the answer comes back empty.
// Every model call goes through one breaker: when the provider is down or
// out of credit, features fall back at once instead of waiting 30 s each.
export function structured(options) {
  return breaker('ai').run(() => structuredOnce(options).catch((error) => {
    // A request the provider refused (bad input, 4xx other than 429) is not an outage.
    if (error?.status && error.status < 500 && error.status !== 429) error.countsAsFailure = false
    throw error
  }))
}
// `temperature` (optional) is passed to chat-completions providers (DeepSeek,
// xAI) so scoring the same text twice gives the same result; OpenAI reasoning
// models and Anthropic ignore it here.
// `timeout` (optional, ms) replaces the client's 30 s for a long answer, with
// no silent retry, so the caller knows how long it can take at most.
async function structuredOnce({ system, user, schema, name = 'result', maxTokens = 3000, effort, temperature, timeout }) {
  const config = aiConfig()
  if (!config) throw Object.assign(new Error('No AI key is configured'), { countsAsFailure: false })
  const client = await clientFor(config)
  const options = timeout ? { timeout, maxRetries: 0 } : undefined
  const model = config.model || (config.provider === 'xai' ? await xaiModel(client) : DEFAULT_MODEL[config.provider])

  if (config.provider === 'deepseek') {
    // DeepSeek has JSON mode but no schema enforcement: the schema goes into
    // the instructions and the reply is checked with zod.
    const { zodResponseFormat } = await import('openai/helpers/zod')
    const jsonSchema = zodResponseFormat(schema, name).json_schema.schema
    const completion = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: `${system}\n\nReply with one JSON object only, matching this JSON schema:\n${JSON.stringify(jsonSchema)}` },
        { role: 'user', content: user }
      ],
      max_tokens: Math.min(maxTokens, 8000),
      response_format: { type: 'json_object' },
      ...(temperature != null ? { temperature } : {})
    }, options)
    try {
      const result = schema.safeParse(JSON.parse(completion.choices[0]?.message?.content ?? ''))
      return result.success ? result.data : null
    } catch { return null }
  }

  if (config.provider === 'xai') {
    const { zodResponseFormat } = await import('openai/helpers/zod')
    const completion = await client.chat.completions.parse({
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      max_tokens: maxTokens,
      response_format: zodResponseFormat(schema, name),
      ...(temperature != null ? { temperature } : {})
    }, options)
    return completion.choices[0]?.message?.parsed ?? null
  }

  if (config.provider === 'openai') {
    const { zodTextFormat } = await import('openai/helpers/zod')
    const response = await client.responses.parse({
      model,
      instructions: system,
      input: user,
      max_output_tokens: maxTokens,
      ...(effort ? { reasoning: { effort } } : {}),
      text: { format: zodTextFormat(schema, name) }
    }, options)
    return response.output_parsed ?? null
  }

  // The SDK's zod helper takes zod 4 schemas only (ours are zod 3: it threw
  // "reading 'def'" on every call), so the schema goes over as JSON schema,
  // made the same way as for DeepSeek, and the reply is checked with zod.
  const { zodResponseFormat } = await import('openai/helpers/zod')
  const { jsonSchemaOutputFormat } = await import('@anthropic-ai/sdk/helpers/json-schema')
  let response
  try {
    response = await client.messages.parse({
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { format: jsonSchemaOutputFormat(zodResponseFormat(schema, name).json_schema.schema) }
    }, options)
  } catch (error) {
    // A reply cut short (max_tokens) or refused is not JSON: no answer, not an outage.
    if (/Failed to parse structured output/.test(error?.message ?? '')) return null
    throw error
  }
  const result = schema.safeParse(response.parsed_output)
  return result.success ? result.data : null
}

// A tiny round trip to prove a key works; returns the model's one-word answer.
export async function testConnection() {
  const { z } = await import('zod')
  const out = await structured({
    name: 'ping',
    schema: z.object({ answer: z.string() }),
    maxTokens: 1000,
    effort: 'low',
    system: 'Reply with the single word "ready".',
    user: 'ping'
  })
  return out?.answer ?? ''
}

// Which service a pasted key belongs to: the prefix says it for Claude and
// Grok; a plain "sk-" key can be OpenAI or DeepSeek, so each is asked.
export async function detectProvider(key) {
  if (key.startsWith('sk-ant-')) return 'anthropic'
  if (key.startsWith('xai-')) return 'xai'
  if (!key.startsWith('sk-')) return null
  const { default: OpenAI } = await import('openai')
  for (const provider of ['openai', 'deepseek']) {
    try {
      await new OpenAI({ apiKey: key, baseURL: BASE_URL[provider], timeout: 15000, maxRetries: 0 }).models.list()
      return provider
    } catch (err) {
      if (err?.status && err.status !== 401 && err.status !== 403) return provider // the key is known there, just limited
    }
  }
  return null
}
