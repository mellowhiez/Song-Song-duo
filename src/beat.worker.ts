import { compose } from './lofi.ts'
const track = compose()
postMessage(track, { transfer: [track.buffer] })
