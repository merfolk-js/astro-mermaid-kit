A caption written on the fence line shows beside the generated one.

```mermaid caption="Login flow"
flowchart LR
  Visitor --> Login
```

It is inline Markdown: a link, strong, emphasis and code. HTML in it is text. The line of a
backtick fence cannot hold a backtick, so a caption with inline code opens its fence with tildes.
Prettier would turn the tildes back into backticks, so it is told to leave the fence alone.

<!-- prettier-ignore -->
~~~mermaid caption="From the [auth spec](/specs/auth), a **draft** with *open* `TODO` items & <b>no</b> HTML"
flowchart LR
  Spec --> Draft
~~~

A caption that ends in punctuation takes the separator's place.

```mermaid caption='Is it done?'
sequenceDiagram
  Alice->>Bob: Done?
```

A fence without one keeps the generated caption, and other meta is left alone.

```mermaid title="ignored" {1}
flowchart LR
  Plain --> Caption
```

HTML and a lone `<` in a caption stay text, in the caption and in the diagram's name.

```mermaid caption="<script>alert(1)</script> and 1 < 2"
flowchart LR
  Text --> Only
```
