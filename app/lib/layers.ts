/**
 * Stack of open overlays (modals and dropdown lists), topmost last.
 * ESC and Tab only act on the top layer, and a newer layer is drawn above older ones.
 */
const stack: symbol[] = [];

export const layers = {
  push(token: symbol) {
    stack.push(token);
  },
  remove(token: symbol) {
    const i = stack.indexOf(token);
    if (i >= 0) stack.splice(i, 1);
  },
  isTop(token: symbol) {
    return stack[stack.length - 1] === token;
  },
  indexOf(token: symbol) {
    return stack.indexOf(token);
  },
  size() {
    return stack.length;
  },
};
