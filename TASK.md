# Task: the tax percent of a linked part follows its purchase, like its unit price

Change `src/linkedPartRule.js` only.

## Terms
- A **linked part** is a stored part for which `isRealStockAllocation` is true: its units were taken from a
  part of a source order.
- A linked part is **bought** when its **stored** `status` (read with `canonStatus`) is none of
  `CANCELLED`, `NEW`, `PENDING_OFFER`, `RFP_SENT`, `AWARDED`.
- The **effective tax percent** of a part: its `taxPercent`; when that is missing, `null` or `""`, it is `14`.

## Now
A write that changes the `unitCost` of a bought linked part is refused (`allocPartClientRefusal` for
parts with an id, `unnumberedPartRefusal` for parts without one). A write that changes its
`taxPercent` is accepted.

## Wanted
The tax percent is held exactly as the unit price is: same parts, same writes.

### Parts with an id (`allocPartClientRefusal`)
- Refuse a write that changes the effective tax percent of a bought linked part, up or down.
- The reference is the **stored** value of that part, not the source part's.
- "Unchanged" compares effective values the way the quantity is compared: `"14"` equals `14`; missing,
  `null`, `""` and `14` are all the same; `0` is not equal to them.
- `error` starts `Refused:`, names the part (its `description`, or its `id`), says that the **tax percent**
  of units taken from a source order is the one they were bought with and cannot be changed, and ends as
  the others do with `Nothing was changed.` `errorAr` says the same in Arabic.
- When the price and the tax percent both change, or there are other problems too, one answer reports
  them all.
- A refusal for the price alone keeps today's text exactly.

### Parts without an id (`unnumberedPartRefusal`)
- Pairing inside a group is now on **both** equal `unitCost` and equal effective tax percent, one for one.
  Everything else about this function stays: refuse when a sent part is left over **and** a bought stored
  part of that group is left over.
- The refusal names both: "unit price" and "tax percent".

## Must stay exactly as it is
- Every case refused or accepted today, other than the tax change above.
- Still accepted: writes that send price and tax back unchanged (also with other edits: notes,
  description, a lower quantity); tax changes of parts that are not linked, of linked parts that are not
  bought, and of links that name nothing real; removing a linked part; any write on a `REJECTED` order.
- No function changes its arguments. No new imports.

## Success
`npm test` stays green, and further tests of the rules above pass.
