import { describe, it, expect } from 'vitest';
import { epicOrderBlock, readEpicOrderTotal } from './epicOrderTotal';

// Stand-in markup: Epic's real checkout needs a signed-in account.
function page(body: string): Document {
  const doc = document.implementation.createHTMLDocument();
  doc.body.innerHTML = body;
  return doc;
}

const button = (doc: Document) => doc.querySelector('button')!;
const summary = (total: string) => `<div>Price</div><div>$19.99</div><div>Total</div><div>${total}</div>`;

describe('readEpicOrderTotal', () => {
  it.each(['Total\n$0.00', 'Total: €0.00', 'TOTAL 0,00 €', 'Order Total\nTHB 0.00', 'Price\n$19.99\nSale Discount\n-$19.99\nTotal\n$0.00'])(
    'reads %j as zero', (text) => expect(readEpicOrderTotal(text)).toBe('zero'));

  it.each(['Total\n$19.99', 'Total: €0.50', 'Total 0,01 €', 'Total\n฿1,290.00', 'Total\n$0.00\nOrder Total\n$5.00'])(
    'reads %j as positive', (text) => expect(readEpicOrderTotal(text)).toBe('positive'));

  it.each(['', 'Place Order', 'Subtotal\n$0.00', 'Total', 'Total\nLoading', 'Price\n$0.00'])(
    'does not guess from %j', (text) => expect(readEpicOrderTotal(text)).toBe('unknown'));
});

describe('epicOrderBlock', () => {
  const store = page('');

  it('places an order only when its total reads as zero', () => {
    expect(epicOrderBlock(button(page(`${summary('$0.00')}<button>Place Order</button>`)), store)).toBeNull();
    expect(epicOrderBlock(button(page(`${summary('$19.99')}<button>PLACE ORDER</button>`)), store)).toBe('total above zero');
    expect(epicOrderBlock(button(page('<button>Place Order</button>')), store)).toBe('total unreadable');
  });

  it.each(['Add to library', 'I accept'])('lets "%s" through unless a positive total shows', (label) => {
    expect(epicOrderBlock(button(page(`<button>${label}</button>`)), store)).toBeNull();
    expect(epicOrderBlock(button(page(`${summary('$0.00')}<button>${label}</button>`)), store)).toBeNull();
    expect(epicOrderBlock(button(page(`${summary('$19.99')}<button>${label}</button>`)), store)).toBe('total above zero');
  });

  it("reads only the button's own dialog on the product page", () => {
    const doc = page(`<div>Total</div><div>0</div><div role="dialog">${summary('$19.99')}<button>Place Order</button></div>`);
    expect(epicOrderBlock(button(doc), doc)).toBe('total above zero');
    const free = page(`<div>Total</div><div>42</div><div role="dialog">${summary('$0.00')}<button>Place Order</button></div>`);
    expect(epicOrderBlock(button(free), free)).toBeNull();
  });
});
