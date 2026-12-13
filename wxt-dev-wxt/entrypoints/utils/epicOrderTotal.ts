// The last check before a claim tab confirms an Epic order: "Place Order" is
// also the label on a paid checkout, so the order's total decides.
export type EpicOrderTotal = "zero" | "positive" | "unknown";

// A line starting with "Total" and the amount after it, on that line or the
// next. Not "Subtotal". English: the claim tab opens the store in en-US.
const TOTAL_LINE = /^[^\S\n]*(?:(?:order|grand)\s+)?total\b[^\S\n]*:?\s*([^\n]*)/gim;
const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"]';

// Any digit but 0 makes it positive, whatever the currency or separators.
export function readEpicOrderTotal(text: string): EpicOrderTotal {
    const amounts = Array.from(text.matchAll(TOTAL_LINE), (match) => match[1]).filter((amount) => /\d/.test(amount));
    if (amounts.length === 0) return "unknown";
    return amounts.some((amount) => /[1-9]/.test(amount)) ? "positive" : "zero";
}

// "Place Order" needs a total that reads as zero: one that can't be read is
// left to the user. Epic's other labels ("Add to library", "I accept") only
// appear on a free order or after one is placed, so a positive total is what
// stops them. `page` is the product page: there only the button's own dialog
// counts, since the page around it has unrelated text. Gives back why the
// button must not be clicked, or null when it may be.
export function epicOrderBlock(button: HTMLButtonElement, page: Document): "total above zero" | "total unreadable" | null {
    const doc = button.ownerDocument;
    const scope = (doc === page ? button.closest<HTMLElement>(DIALOG_SELECTOR) : null) ?? doc.body;
    const total = readEpicOrderTotal(scope.innerText ?? "");
    const isPlaceOrder = (button.textContent ?? "").trim().toLowerCase() === "place order";
    if (total === "positive") return "total above zero";
    return isPlaceOrder && total === "unknown" ? "total unreadable" : null;
}
