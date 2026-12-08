---
title: Views
description: The kernel ships no template engine. Here is what our apps use, and how to use another.
---

# Views

The kernel has no view layer, and no engine is privileged. A view is a
dependency you add, not a feature you inherit.

## What our applications use

The example and the reference app both use [Latte](https://latte.nette.org). It
escapes by context, its templates compile to plain PHP, and it has no runtime
dependency of its own. That is a choice about our code, not a rule about yours.

```php
final class View
{
    private \Latte\Engine $latte;

    public function __construct(string $directory)
    {
        $this->latte = new \Latte\Engine();
        $this->latte->setTempDirectory($directory . '/../var/latte');
    }

    /** @param array<string, mixed> $data */
    public function render(string $template, array $data, int $status = 200): Response
    {
        return Response::html($this->latte->renderToString($template, $data), $status);
    }
}
```

A controller then returns `$this->view->render('home.latte', ['name' => $name])`,
and the kernel does not know or care what produced the string.

## Using another engine

Nothing in the kernel changes. `Response::html()` takes a string:

```php
// Twig, Blade, Plates, hand-written PHP: same contract.
$twig = new \Twig\Environment(new \Twig\Loader\FilesystemLoader(__DIR__ . '/templates'));
$html = $twig->render('home.html.twig', ['name' => $name]);

return Response::html($html);
```

The one rule that survives the swap: **escaping stays the default**. Every engine
above escapes on output; if you choose one that does not, escaping becomes
something each template has to remember, and one forgotten line is an XSS. Our
`e()` helper exists for that case, not as an alternative to a real engine.

## What we do not promise

- No `view()` helper in the kernel, no global template state, no layout
  inheritance of our own.
- No official engine package. We document what we use; if a second engine earns a
  page, it gets a page, not a place in the kernel.

That leaves room for the useful thing: a demo of the same application rendered
with Twig, to show that the framework is not hiding a view layer in its sleeve.
