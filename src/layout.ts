// Each date is a single timeline. Events are ordered by start and then by
// decreasing end in hits(). Only overlapping time intervals share a row.
export function timeColumns(items: { start: number; end: number }[]) {
  const result: { left: string; width: string }[] = []
  let start = 0
  while (start < items.length) {
    let stop = start
    let end = items[start].end
    const columns: number[][] = []
    const lanes: number[] = []
    for (; stop < items.length && items[stop].start < end; stop++) {
      const item = items[stop]
      end = Math.max(end, item.end)
      let slot = columns.findIndex((column) => items[column[column.length - 1]].end <= item.start)
      if (slot < 0) slot = columns.push([]) - 1
      columns[slot].push(stop)
      lanes.push(slot)
    }
    if (start === stop) {
      result.push({ left: '0%', width: '100%' })
      start++
      continue
    }
    for (let i = start; i < stop; i++) {
      const slot = lanes[i - start]
      const item = items[i]
      let right = slot + 1
      while (
        right < columns.length &&
        !columns[right].some((j) => items[j].start < item.end && item.start < items[j].end)
      )
        right++
      result.push({
        left: (100 * slot) / columns.length + '%',
        width: (100 * (right - slot)) / columns.length + '%',
      })
    }
    start = stop
  }
  return result
}
