# Contract

## The functions
Both answer `null` or `{ error: string, errorAr: string }`. The caller answers HTTP 400 with the returned
object and writes nothing; `null` lets the write go on. The callers are already in place.

`allocPartClientRefusal(storedOrder, newItems, orders)`
- `storedOrder`: the order as stored. `newItems`: the order's lines as they would be after the write.
  `orders`: all stored orders.
- Called for a whole-order save, a single-line edit and a single-part update.

`unnumberedPartRefusal(storedOrder, newItems, orders)`
- Called for the whole-order save and the single-line edit, after the first one and after the link fields
  of parts without an id have been put back on `newItems` from the stored order.

Sample:

    stored = { id: 'A', internalOrderNumber: 'N-A', status: 'OPEN', items: [{ id: 'L1', components: [
      { id: 'p1', description: 'rod', quantity: 5, unitCost: 50, taxPercent: 14, source: 'PROCUREMENT',
        status: 'ORDERED', poNumber: 'R-1', allocatedFromStockOrderId: 'S',
        allocatedFromStockCompId: 'sp', allocatedFromStockOrderRef: 'N-S' } ] }] }
    source = { id: 'S', items: [{ id: 'SL', components: [{ id: 'sp', quantity: 5, unitCost: 50, taxPercent: 14, status: 'ORDERED' }] }] }
    allocPartClientRefusal(stored, stored.items, [stored, source]) // -> null

Linked parts taken from goods already in store have `source: 'STOCK'` and a status such as `RESERVED`.

## Stand-ins (`src/helpers.js`)
| name | signature | result |
|---|---|---|
| `isObjPart` | `(x)` | true for a plain object |
| `canonStatus` | `(text)` | upper case, spaces and `-` as `_`; `''` for non-text |
| `partIdKey` | `(part)` | `'id:<id>'` or `null` |
| `partPlaces` | `(items)` | `Map(part -> { lk: line key, n: copy number of its id in that line })` |
| `isRealStockAllocation` | `(order, part, orders)` | the part's link names a part of another stored order |
| `isOnTheWayPart` | `(part)` | linked part whose goods are not yet in store |
| `stockDupFree` | `(sourceOrder, partId, orders)` | `null` here (the source holds the id once) |
| `ownRowAllocIndex`, `partStatusAP` | `(orders)`, `(index, order, part)` | an index; the source part's status |
