const ICONS: Record<string, string> = {
  "\ud83d\udc8e": "diamond",
  "\ud83e\udde9": "puzzle",
  "\ud83d\udc0d": "snake",
  "\ud83c\udfc3": "run",
  "\ud83c\udf54": "food",
  "\ud83c\udf5e": "bread",
  "\ud83e\udd69": "meat",
  "\ud83e\uddc0": "food",
  "\ud83c\udf45": "tomato",
  "\ud83e\uddc5": "greens",
  "\ud83e\udd6c": "greens",
  "\ud83e\udd54": "potato",
  "\ud83e\uddc2": "food",
  "\ud83e\udd6b": "tomato",
  "\ud83c\udf5f": "fries",
  "\ud83e\udd6a": "sandwich",
  "\ud83e\udd57": "greens",
  "\ud83c\udf2f": "taco",
  "\ud83e\uddd1\u200d\ud83d\udcbb": "person",
  "\ud83d\udc69\u200d\ud83c\udfa4": "person",
  "\ud83e\uddd1\u200d\ud83d\ude80": "person",
  "\ud83d\udc69\u200d\ud83c\udfa8": "person",
  "\ud83e\uddd1\u200d\ud83c\udfeb": "person",
  "\ud83e\uddd1\u200d\ud83d\udd27": "person",
  "\ud83d\udcb5": "cash",
  "\ud83d\udd79\ufe0f": "gamepad",
  "\ud83d\udd79": "gamepad",
  "\ud83e\udd64": "coffee",
  "\ud83c\udf89": "trophy",
  "\ud83c\udfab": "ticket",
  "\ud83d\udd27": "wrench",
  "\ud83e\uddf9": "broom",
  "\ud83d\udce6": "box",
  "\ud83d\udee0\ufe0f": "build",
  "\ud83d\udd04": "rotation",
  "\ud83c\udfae": "gamepad",
  "\ud83c\udfc6": "trophy",
  "\ud83d\udda5\ufe0f": "computer",
  "\ud83d\udda5": "computer",
  "\ud83d\udecb\ufe0f": "chair",
  "\ud83d\udecb": "chair",
  "\ud83d\ude8c": "bus",
  "\ud83d\udcfa": "computer",
  "\ud83d\udcba": "chair",
  "\ud83e\udeb5": "desk",
  "\ud83d\uddb1\ufe0f": "mouse",
  "\ud83d\udd0a": "speaker",
  "\ud83d\udd07": "mute",
  "\ud83d\udc65": "group",
  "\ud83e\udd1d": "group",
  "\ud83d\udcb3": "cash",
  "\u26a0\ufe0f": "star",
  "\ud83d\udcbe": "box",
  "\ud83d\uddfa\ufe0f": "map",
  "\u2600\ufe0f": "sun",
  "\u2600": "sun",
  "\u263e": "moon",
  "\u25d2": "sunset",
  "\ud83c\udfd7\ufe0f": "expand",
  "\ud83d\udcca": "chart",
  "\ud83d\udd52": "clock",
  "\u2b50": "star",
  "\u2615": "coffee",
  "\u26a1": "sun"
};

const pattern = new RegExp(Object.keys(ICONS).sort((a, b) => b.length - a.length).join('|'), 'gu');

function replaceIcons(node: Text): void {
  const text = node.data;
  pattern.lastIndex = 0;
  if (!pattern.test(text)) return;
  pattern.lastIndex = 0;
  const fragment = document.createDocumentFragment();
  let position = 0;
  for (const match of text.matchAll(pattern)) {
    const offset = match.index;
    fragment.append(document.createTextNode(text.slice(position, offset)));
    const image = document.createElement('img');
    image.className = 'game-icon';
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    image.src = '/assets/icons/game-icons/' + ICONS[match[0]] + '.svg';
    fragment.append(image);
    position = offset + match[0].length;
  }
  fragment.append(document.createTextNode(text.slice(position)));
  node.replaceWith(fragment);
}

function scan(node: Node): void {
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.parentElement?.closest('script, style, textarea, [contenteditable="true"]')) return;
    replaceIcons(node as Text);
  } else if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName !== 'IMG') {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    nodes.forEach(replaceIcons);
  }
}

export function installGameIcons(root: HTMLElement): void {
  scan(root);
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') scan(record.target);
      else record.addedNodes.forEach(scan);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true });
}
