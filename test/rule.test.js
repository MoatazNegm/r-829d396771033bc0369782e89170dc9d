import test from 'node:test';
import assert from 'node:assert/strict';
import { allocPartClientRefusal as check } from '../src/linkedPartRule.js';

const part = (over = {}) => ({ id: 'p1', description: 'rod', quantity: 5, unitCost: 50, source: 'PROCUREMENT', status: 'ORDERED', poNumber: 'R-1', allocatedFromStockOrderId: 'S', allocatedFromStockCompId: 'sp', ...over });
const world = () => {
    const stored = { id: 'A', internalOrderNumber: 'N-A', status: 'OPEN', items: [{ id: 'L1', components: [part()] }] };
    const source = { id: 'S', items: [{ id: 'SL', components: [{ id: 'sp', quantity: 5, unitCost: 50, status: 'ORDERED' }] }] };
    return { stored, source, orders: [stored, source], next: structuredClone(stored.items) };
};

test('a part sent back as stored passes', () => {
    const w = world();
    assert.equal(check(w.stored, w.next, w.orders), null);
});

test('a changed status is refused', () => {
    const w = world();
    w.next[0].components[0].status = 'AWARDED';
    assert.match(check(w.stored, w.next, w.orders).error, /^Refused: .*Nothing was changed\./);
});
