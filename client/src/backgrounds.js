// Backgrounds a person can put behind themselves in place of the blur.
export const BACKGROUNDS = [
  // focusX: where the crop centres horizontally when the frame is narrower
// than the picture (a phone held upright), so the board and logo stay in.
  // Christmas (Galina, 2026-12-21: «christmas mood, американ стайл, гостиная,
  // за окном снег, шикарная ёлка с камином»): fireplace left, tree right, the
  // snowy dusk window in the middle stays dark blue behind the head. On an
  // upright phone the crop keeps the window and the edge of the tree.
  { id: 'christmas', label: 'Christmas', src: '/backgrounds/christmas.jpg', focusX: 0.6 },
  { id: 'classroom', label: 'Classroom', src: '/backgrounds/classroom.jpg', focusX: 0.45 },
  { id: 'forest-house', label: 'Forest house', src: '/backgrounds/forest-house.jpg' },
  { id: 'sci-fi', label: 'Neon city', src: '/backgrounds/sci-fi.jpg' },
  { id: 'library', label: 'Library', src: '/backgrounds/library.jpg' }
]
