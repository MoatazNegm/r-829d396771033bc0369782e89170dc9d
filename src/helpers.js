// Stand-ins for code outside this piece. Their behaviour is described in CONTRACT.md. Do not change this file.
export const isObjPart = (c) => c != null && typeof c === 'object' && !Array.isArray(c);

export const canonStatus = (v) => (typeof v === 'string' && v.trim()) ? v.trim().toUpperCase().replace(/[\s-]+/g, '_') : '';

export const partIdKey = (c) => (c.id !== undefined && c.id !== null && c.id !== '') ? 'id:' + String(c.id) : null;

export const partPlaces = (items) => {
    const m = new Map();
    (Array.isArray(items) ? items : []).forEach((it, li) => {
        if (!it || typeof it !== 'object' || !Array.isArray(it.components)) return;
        const lk = (it.id !== undefined && it.id !== null && it.id !== '') ? 'line:' + String(it.id) : 'pos:' + li;
        const seen = new Map();
        it.components.forEach(c => {
            if (!isObjPart(c)) return;
            const k = partIdKey(c) || '';
            const n = seen.get(k) || 0;
            seen.set(k, n + 1);
            m.set(c, { lk, n });
        });
    });
    return m;
};

const partsOf = (order) => (Array.isArray(order?.items) ? order.items : []).flatMap(it => (Array.isArray(it?.components) ? it.components : [])).filter(isObjPart);

export const isRealStockAllocation = (order, c, orders) => {
    if (!isObjPart(c) || !c.allocatedFromStockOrderId) return false;
    const source = orders.find(o => o && o.id === c.allocatedFromStockOrderId);
    if (!source || source.id === order?.id) return false;
    return !c.allocatedFromStockCompId || partsOf(source).some(p => p.id === c.allocatedFromStockCompId);
};

export const isOnTheWayPart = (c) => Boolean(c.allocatedFromStockOrderId) && (c.source === 'PROCUREMENT' || (c.source === 'CONSUMED' && Boolean(c.poNumber)));

export const stockDupFree = () => null;
export const ownRowAllocIndex = () => new Map();
export const partStatusAP = (index, order, part) => part?.status;
