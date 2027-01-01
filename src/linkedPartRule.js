import { canonStatus, isObjPart, partIdKey, partPlaces, isRealStockAllocation, isOnTheWayPart, stockDupFree, partStatusAP, ownRowAllocIndex } from './helpers.js';

const NOT_OWED_STATUSES = ['CANCELLED', 'NEW', 'PENDING_OFFER', 'RFP_SENT', 'AWARDED'];
const emptyV = (v) => v === undefined || v === null || v === '';
const sameTerm = (a, b) => {
    if (emptyV(a) && emptyV(b)) return true;
    if (emptyV(a) || emptyV(b)) return false;
    const na = Number(a), nb = Number(b);
    if (typeof a !== 'object' && typeof b !== 'object' && Number.isFinite(na) && Number.isFinite(nb) && String(a).trim() !== '' && String(b).trim() !== '') return na === nb;
    return JSON.stringify(a) === JSON.stringify(b);
};
const showV = (v) => (emptyV(v) ? 'empty' : (typeof v === 'object' ? JSON.stringify(v) : String(v))).slice(0, 40);

const isBought = (storedPart) => !NOT_OWED_STATUSES.includes(canonStatus(storedPart.status));
const orderNum = (o) => o.internalOrderNumber || o.customerReferenceNumber || o.id;
const ref = (s) => s.allocatedFromStockOrderRef || s.allocatedFromStockOrderId;
const refusal = (storedOrder, en, ar, way, wayAr) => ({
    error: `Refused: in order ${orderNum(storedOrder)} ${en.join('. Also ')}. Way out: ${way} If your screen shows an older copy of this order, reload it and make your change again. Nothing was changed.`,
    errorAr: `مرفوض: في الطلب ${orderNum(storedOrder)} ${ar.join('. وأيضاً ')}. الحل: ${wayAr} إذا كانت الشاشة تعرض نسخة أقدم من هذا الطلب، أعد تحميله ثم أعد التعديل. لم يتم تغيير أي شيء.`
});
const PRICE_RULE = 'the unit price of units taken from a source order is the price they were bought for and cannot be changed';
const PRICE_RULE_AR = 'سعر الوحدة للوحدات المأخوذة من أمر مصدر هو السعر الذي اشتُريت به ولا يمكن تغييره';
const PRICE_WAY = 'keep the stored unit price on that part and save again.';
const PRICE_WAY_AR = 'أبقِ سعر الوحدة المخزن على هذا المكوّن ثم احفظ مرة أخرى.';
const taxOf = (part) => (emptyV(part.taxPercent) ? 14 : part.taxPercent);
const TAX_RULE = 'the tax percent of units taken from a source order is the one they were bought with and cannot be changed';
const TAX_RULE_AR = 'نسبة الضريبة للوحدات المأخوذة من أمر مصدر هي النسبة التي اشتُريت بها ولا يمكن تغييرها';
const TAX_WAY = 'keep the stored tax percent on that part and save again.';
const TAX_WAY_AR = 'أبقِ نسبة الضريبة المخزنة على هذا المكوّن ثم احفظ مرة أخرى.';
const BOTH_WAY = 'keep the stored unit price and tax percent on that part and save again.';
const BOTH_WAY_AR = 'أبقِ سعر الوحدة ونسبة الضريبة المخزنين على هذا المكوّن ثم احفظ مرة أخرى.';

const ALLOC_OWNED_FIELDS =[['status', 'status'], ['poNumber', 'PO number'], ['sendPoId', 'PO group'], ['source', 'source']];
export const allocPartClientRefusal = (storedOrder, newItems, orders) => {
    if (!storedOrder || canonStatus(storedOrder.status) === 'REJECTED' || !Array.isArray(orders)) return null;
    const storedPl = partPlaces(storedOrder.items), sentPl = partPlaces(newItems);
    const sent = [];
    (Array.isArray(newItems) ? newItems : []).forEach(it => { if (it && typeof it === 'object' && Array.isArray(it.components)) it.components.forEach(c => { if (isObjPart(c)) sent.push(c); }); });
    const sentIdN = new Map();
    sent.forEach(c => { const k = partIdKey(c); if (k) sentIdN.set(k, (sentIdN.get(k) || 0) + 1); });
    const used = new Set();
    const owned = [], raise = new Map(), badQty = [], withdrawn = [], priced = [], taxed = [];
    storedPl.forEach((pl, s) => {
        const k = partIdKey(s);
        if (!k || !isRealStockAllocation(storedOrder, s, orders)) return;
        if ((sentIdN.get(k) || 0) > 1) return;
        let i = sent.findIndex((c, j) => !used.has(j) && partIdKey(c) === k && (sentPl.get(c) || {}).lk === pl.lk && (sentPl.get(c) || {}).n === pl.n);
        if (i < 0) i = sent.findIndex((c, j) => !used.has(j) && partIdKey(c) === k);
        if (i < 0) return;
        used.add(i);
        const c = sent[i];
        const ch = ALLOC_OWNED_FIELDS.filter(([f]) => (f === 'status' ? canonStatus(s[f]) !== canonStatus(c[f]) : String(s[f] ?? '') !== String(c[f] ?? '')));
        if (ch.length) owned.push({ s, ch: ch.map(([f, en]) => `${en} ${showV(s[f])} -> ${showV(c[f])}`) });
        if (isBought(s) && !sameTerm(s.unitCost, c.unitCost)) priced.push({ s, v: c.unitCost });
        if (isBought(s) && !sameTerm(taxOf(s), taxOf(c))) taxed.push({ s, v: taxOf(c) });
        if (sameTerm(s.quantity, c.quantity)) return;
        const newQ = (typeof c.quantity === 'number' || (typeof c.quantity === 'string' && c.quantity.trim() !== '')) ? Number(c.quantity) : NaN;
        if (!(Number.isFinite(newQ) && newQ > 0)) { badQty.push({ s, v: c.quantity }); return; }
        const oldQ = Number(s.quantity);
        if (newQ !== (Number.isFinite(oldQ) ? oldQ : 0)) {
            const so = orders.find(o => o && o.id === s.allocatedFromStockOrderId);
            let sc = null;
            (so && Array.isArray(so.items) ? so.items : []).forEach(it => (it && Array.isArray(it.components) ? it.components : []).forEach(x => { if (!sc && isObjPart(x) && s.allocatedFromStockCompId && x.id === s.allocatedFromStockCompId) sc = x; }));
            const released = Math.max(0, Number(s.poReleasedQty) || 0);
            if (sc && isOnTheWayPart(s) && !NOT_OWED_STATUSES.includes(canonStatus(s.status))
                && newQ > (Number.isFinite(oldQ) ? oldQ : 0) + released + (released ? 1e-9 : 0)) {
                const readable = { ...so, items: so.items.filter(it => it && Array.isArray(it.components)) };
                const comp = stockDupFree(readable, sc.id, orders)?.primary.comp ?? sc;
                if (NOT_OWED_STATUSES.includes(canonStatus(partStatusAP(ownRowAllocIndex(orders), readable, comp)))) {
                    withdrawn.push({ s, newQ });
                    return;
                }
            }
            const key = String(s.allocatedFromStockOrderId) + '|' + String(s.allocatedFromStockCompId ?? '');
            if (!raise.has(key)) raise.set(key, { so, sc, extra: 0, parts: [] });
            const r = raise.get(key);
            r.extra += newQ - (Number.isFinite(oldQ) ? oldQ : 0);
            r.parts.push({ s, oldQ, newQ });
        }
    });
    const over = [...raise.values()].filter(r => {
        const dup = (r.sc && r.so && canonStatus(r.so.status) !== 'REJECTED') ? stockDupFree(r.so, r.sc.id, orders) : null;
        const free = (r.sc && r.so && canonStatus(r.so.status) !== 'REJECTED') ? (dup ? dup.free : Math.max(0, Number(r.sc.quantity) || 0)) : 0;
        r.free = free;
        return r.extra > free;
    });
    if (!owned.length && !over.length && !badQty.length && !withdrawn.length && !priced.length && !taxed.length) return null;
    const en = [], ar = [];
    if (owned.length) {
        en.push(`${owned.length > 1 ? owned.length + ' parts' : 'a part'} taken from stock would change what the stock order owns: ${owned.slice(0, 3).map(o => `${o.s.description || o.s.id} (from stock order ${ref(o.s)}: ${o.ch.join(', ')})`).join('; ')}. The status, PO number and source of a stock-allocation part follow its stock order; this order cannot award it again or issue its own PO on it`);
        ar.push(`مكوّن مأخوذ من المخزون سيتغير فيه ما يملكه أمر المخزون (${owned.slice(0, 3).map(o => `${o.s.id} من أمر المخزون ${ref(o.s)}`).join('، ')}). حالة مكوّن التخصيص من المخزون ورقم أمر الشراء ومصدره تتبع أمر المخزون؛ لا يمكن لهذا الطلب ترسيته مرة أخرى أو إصدار أمر شراء خاص به عليه`);
    }
    if (over.length) {
        const why = (r) => {
            const s0 = r.parts[0].s, what = s0.description || s0.id, asks = `the change asks for ${r.extra} more (${r.parts.map(p => `${p.s.id}: ${showV(p.s.quantity)} -> ${showV(p.newQ)}`).join(', ')})`;
            if (!r.so) return `the stock order ${ref(s0)} of ${what} is not found, so no free quantity can be read; ${asks}`;
            if (canonStatus(r.so.status) === 'REJECTED') return `the stock order ${ref(s0)} of ${what} is rejected and gives nothing more; ${asks}`;
            if (!r.sc) return `the stock link of ${what} names no stock part of stock order ${ref(s0)} (older data), so no free quantity can be read; ${asks}`;
            return `stock order ${ref(s0)} holds only ${r.free} more of ${what}, ${asks}`;
        };
        const whyAr = (r) => {
            const s0 = r.parts[0].s;
            if (!r.so) return `أمر المخزون ${ref(s0)} غير موجود فلا يمكن معرفة الكمية المتاحة والتعديل يطلب ${r.extra} إضافية`;
            if (canonStatus(r.so.status) === 'REJECTED') return `أمر المخزون ${ref(s0)} مرفوض ولا يعطي شيئاً والتعديل يطلب ${r.extra} إضافية`;
            if (!r.sc) return `ربط المكوّن ${s0.id} لا يحدد مكوّن مخزون في أمر المخزون ${ref(s0)} (بيانات قديمة) فلا يمكن معرفة الكمية المتاحة والتعديل يطلب ${r.extra} إضافية`;
            return `أمر المخزون ${ref(s0)} لم يبق به إلا ${r.free} والتعديل يطلب ${r.extra} إضافية`;
        };
        en.push(`${over.map(why).join('; ')}. A stock-allocation part may be raised only by what its stock part still holds`);
        ar.push(`${over.map(whyAr).join('؛ ')}. لا تُزاد كمية مكوّن التخصيص من المخزون إلا بقدر ما بقي في مكوّن المخزون`);
    }
    if (badQty.length) {
        en.push(`the quantity of ${badQty.length > 1 ? badQty.length + ' parts' : 'a part'} taken from stock must be a positive number: ${badQty.slice(0, 3).map(b => `${b.s.description || b.s.id} (from stock order ${ref(b.s)}: ${showV(b.s.quantity)} -> ${b.v === undefined ? 'missing' : JSON.stringify(b.v)})`).join('; ')}`);
        ar.push(`كمية مكوّن مأخوذ من المخزون يجب أن تكون رقماً موجباً (${badQty.slice(0, 3).map(b => `${b.s.id}: ${b.v === undefined ? 'مفقودة' : JSON.stringify(b.v)}`).join('، ')})`);
    }
    if (withdrawn.length) {
        const some = withdrawn.slice(0, 3);
        en.push(`the stock part is no longer on a purchase order, so ${withdrawn.length > 1 ? withdrawn.length + ' parts' : 'a part'} taken from it cannot be raised: ${some.map(w => `${w.s.description || w.s.id} (from stock order ${ref(w.s)}: ${showV(w.s.quantity)} -> ${showV(w.newQ)})`).join('; ')}`);
        ar.push(`مكوّن المخزون لم يعد على أمر شراء فلا يمكن زيادة كمية المأخوذ منه (${some.map(w => `${w.s.id} من أمر المخزون ${ref(w.s)}: ${showV(w.s.quantity)} -> ${showV(w.newQ)}`).join('، ')})`);
    }
    if (priced.length) {
        const some = priced.slice(0, 3);
        en.push(`${PRICE_RULE}: ${some.map(p => `${p.s.description || p.s.id} (from stock order ${ref(p.s)}: ${showV(p.s.unitCost)} -> ${showV(p.v)})`).join('; ')}`);
        ar.push(`${PRICE_RULE_AR} (${some.map(p => `${p.s.description || p.s.id} من أمر المخزون ${ref(p.s)}: ${showV(p.s.unitCost)} -> ${showV(p.v)}`).join('، ')})`);
    }
    if (taxed.length) {
        const some = taxed.slice(0, 3);
        en.push(`${TAX_RULE}: ${some.map(p => `${p.s.description || p.s.id} (from stock order ${ref(p.s)}: ${showV(taxOf(p.s))} -> ${showV(p.v)})`).join('; ')}`);
        ar.push(`${TAX_RULE_AR} (${some.map(p => `${p.s.description || p.s.id} من أمر المخزون ${ref(p.s)}: ${showV(taxOf(p.s))} -> ${showV(p.v)}`).join('، ')})`);
    }
    if (!owned.length && !over.length && !badQty.length && !withdrawn.length) {
        if (!taxed.length) return refusal(storedOrder, en, ar, PRICE_WAY, PRICE_WAY_AR);
        if (!priced.length) return refusal(storedOrder, en, ar, TAX_WAY, TAX_WAY_AR);
        return refusal(storedOrder, en, ar, BOTH_WAY, BOTH_WAY_AR);
    }
    const cancelled = over.filter(r => r.so && canonStatus(r.so.status) === 'REJECTED');
    const stockWay = withdrawn.length ? '' : '; then Allocate stock again (it takes what the stock part still holds and makes the rest a procurement part to award and order), or lower the quantity';
    const stockWayAr = withdrawn.length ? '' : '، ثم "تخصيص من المخزون" مرة أخرى (يأخذ ما بقي في مكوّن المخزون ويجعل الباقي مكوّن شراء للترسية والطلب)، أو خفّض الكمية';
    let way = `Remove on that part (remove-component) gives its units back to the stock order${stockWay}.`;
    let wayAr = `"حذف" على هذا المكوّن (remove-component) يعيد كمياته إلى أمر المخزون${stockWayAr}.`;
    if (cancelled.length) {
        if (!owned.length && !badQty.length && !withdrawn.length && cancelled.length === over.length) {
            way = 'add a new part for the extra units.';
            wayAr = 'أضف مكوّناً جديداً للكمية الإضافية.';
        } else {
            const names = cancelled.flatMap(r => r.parts.filter(p => p.newQ > (Number.isFinite(p.oldQ) ? p.oldQ : 0))).map(({ s }) => (((typeof s.description === 'string' && s.description.trim()) || typeof s.description === 'number') && s.description) || s.id);
            way = `for ${names.join(', ')}, add a new part for the extra units. For the other problems: ${way}`;
            wayAr = `بالنسبة إلى ${names.join('، ')}: أضف مكوّناً جديداً للكمية الإضافية. أما المشاكل الأخرى: ${wayAr}`;
        }
    }
    return refusal(storedOrder, en, ar, way, wayAr);
};

const unnumberedParts = (items) => (Array.isArray(items) ? items : [])
    .flatMap(it => (Array.isArray(it?.components) ? it.components : []))
    .filter(c => isObjPart(c) && !partIdKey(c));
const linkKey = (c) => JSON.stringify([String(c.allocatedFromStockOrderId), String(c.allocatedFromStockCompId ?? '')]);

export const unnumberedPartRefusal = (storedOrder, newItems, orders) => {
    if (!storedOrder || canonStatus(storedOrder.status) === 'REJECTED' || !Array.isArray(orders)) return null;
    const groups = new Map();
    unnumberedParts(storedOrder.items).forEach(s => {
        if (!isRealStockAllocation(storedOrder, s, orders)) return;
        const k = linkKey(s);
        if (!groups.has(k)) groups.set(k, { stored: [], sent: [] });
        groups.get(k).stored.push(s);
    });
    unnumberedParts(newItems).forEach(c => groups.get(linkKey(c))?.sent.push(c));
    const priced = [];
    // Pairs stored and sent parts of one group one for one, among those that are alike.
    const pairUp = (stored, sent, alike) => {
        const free = new Set(stored), takenBy = new Map();
        const pair = (c, fits) => {
            const s = [...free].find(x => alike(x, c) && fits(x));
            if (s) {
                free.delete(s);
                takenBy.set(s, c);
            }
            return Boolean(s);
        };
        // Equal status first, then a part not bought, so a bought part stays left over when in doubt.
        const left = sent
            .filter(c => !pair(c, s => canonStatus(s.status) === canonStatus(c.status)))
            .filter(c => !pair(c, s => !isBought(s)) && !pair(c, () => true));
        return { left, free, takenBy };
    };
    const samePrice = (s, c) => sameTerm(s.unitCost, c.unitCost);
    const samePriceAndTax = (s, c) => samePrice(s, c) && sameTerm(taxOf(s), taxOf(c));
    groups.forEach(({ stored, sent }) => {
        // The price is checked on its own too: pairing on the tax percent as well must not let a price change through.
        const price = pairUp(stored, sent, samePrice), both = pairUp(stored, sent, samePriceAndTax);
        priced.push(...stored.filter(s => isBought(s) && (
            (price.left.length && price.free.has(s))
            || (both.left.length && (both.free.has(s) || !isBought(both.takenBy.get(s)))))));
    });
    if (!priced.length) return null;
    const some = priced.slice(0, 3);
    const what = (s) => s.description || s.allocatedFromStockCompId || 'a part without an id';
    const whatAr = (s) => s.description || s.allocatedFromStockCompId || 'مكوّن بلا معرّف';
    return refusal(storedOrder,
        [`${PRICE_RULE}, and ${TAX_RULE}: ${some.map(s => `${what(s)} (from stock order ${ref(s)}, stored unit price ${showV(s.unitCost)}, stored tax percent ${showV(taxOf(s))})`).join('; ')}`],
        [`${PRICE_RULE_AR}، و${TAX_RULE_AR} (${some.map(s => `${whatAr(s)} من أمر المخزون ${ref(s)}، سعر الوحدة المخزن ${showV(s.unitCost)}، نسبة الضريبة المخزنة ${showV(taxOf(s))}`).join('، ')})`],
        BOTH_WAY, BOTH_WAY_AR);
};
