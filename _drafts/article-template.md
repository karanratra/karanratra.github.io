---
layout: post
title: "Article title"
description: "A concise summary for the blog index and search results."
author: Karan Kumar Ratra
image: /assets/img/blog/article-slug/cover.png
og_image: /assets/img/blog/article-slug/cover.png
image_alt: "Describe the cover image for readers who cannot see it"
image_caption: "Optional context that adds meaning beyond the alt text."
categories: [distributed-systems]
tags: [architecture, resilience]
featured: false
zoomable: true
disclosure: "Optional context about the scope or source of the article."
---

Open with the concrete engineering problem. Give the reader a reason to continue before introducing terminology.

<nav class="article-toc" aria-label="Article contents">
  <p>In this article</p>
  <ol>
    <li><a href="#first-section">First section</a></li>
    <li><a href="#second-section">Second section</a></li>
  </ol>
</nav>

## First section {#first-section}

Build the argument from operating constraints, decisions, and consequences.

<div class="article-callout">
  <strong>Design rule</strong>
  <p>Use callouts only for a principle the reader should carry into practice.</p>
</div>

{% include figure.html path="/assets/img/blog/article-slug/diagram.svg" alt="Describe the technical diagram" caption="Explain what the reader should notice in the diagram." zoomable=true %}

```yaml
example:
  code: "Use fenced blocks with an explicit language"
```

## Second section {#second-section}

Use a table when the reader needs to compare several exact mappings.

| Condition | Risk | Response |
| --- | --- | --- |
| Example | Example | Example |

For video:

{% raw %}{% include article_media.html youtube_id="VIDEO_ID" title="Accessible video title" caption="Optional caption" %}{% endraw %}

For audio:

{% raw %}{% include article_media.html audio_src="/assets/media/article-slug/audio.mp3" title="Audio title" caption="Optional caption" %}{% endraw %}
