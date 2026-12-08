// Static search: the index is a JSON file built with the site, never a service.
const input = document.getElementById('q');
const results = document.getElementById('results');

let index = [];

fetch('/search-index.json')
  .then((r) => (r.ok ? r.json() : []))
  .then((data) => { index = data; })
  .catch(() => { index = []; });

function search(term) {
  const t = term.trim().toLowerCase();

  if (t.length < 2) return [];

  return index
    .map((page) => {
      const title = page.title.toLowerCase();
      const text = page.text.toLowerCase();
      let score = 0;
      if (title.includes(t)) score += 10;
      if (title.startsWith(t)) score += 5;
      if (text.includes(t)) score += 1;
      return { page, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((r) => r.page);
}

function excerpt(text, term) {
  const at = text.toLowerCase().indexOf(term);

  if (at < 0) return text.slice(0, 100);

  const start = Math.max(0, at - 30);
  const end = Math.min(text.length, at + 70);

  return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}

function render(list, term) {
  results.textContent = '';

  for (const page of list) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    const span = document.createElement('span');

    a.href = page.path;
    a.textContent = page.title;
    span.textContent = excerpt(page.text, term.trim().toLowerCase());

    li.append(a, span);
    results.append(li);
  }
}

input.addEventListener('input', () => render(search(input.value), input.value));
