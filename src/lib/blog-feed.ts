const blogOrigin = "https://blog.ahammednibras.com";
const blogFeedUrl = `${blogOrigin}/rss.xml`;

export interface BlogArticle {
  title: string;
  url: string;
  pubDate: string;
}

function decodeXmlText(value: string): string {
  // cspell:ignore apos
  const text = value.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1");
  return text.replace(
    /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
    (entity, code: string) => {
      const namedEntities: Record<string, string> = {
        amp: "&",
        lt: "<",
        gt: ">",
        quot: '"',
        apos: "'",
      };

      if (code.startsWith("#x")) {
        return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
      }

      if (code.startsWith("#")) {
        return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
      }

      return namedEntities[code.toLowerCase()] ?? entity;
    },
  );
}

function readTag(item: string, tagName: "title" | "link" | "pubDate") {
  const match = item.match(
    new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i"),
  );
  const value = match?.[1];
  return value ? decodeXmlText(value.trim()) : null;
}

export function parseBlogFeed(xml: string): BlogArticle[] {
  if (!/<rss\b/i.test(xml)) {
    throw new Error("Blog RSS response is not an RSS document");
  }

  const articles = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(
    (match) => {
      const item = match[1];
      if (!item) throw new Error("Blog RSS contains an empty item");

      const title = readTag(item, "title");
      const url = readTag(item, "link");
      const pubDate = readTag(item, "pubDate");

      if (!title || !url || !pubDate) {
        throw new Error("Blog RSS item is missing a title, link, or date");
      }

      const parsedUrl = new URL(url);
      if (
        parsedUrl.origin !== blogOrigin ||
        parsedUrl.search !== "" ||
        parsedUrl.hash !== "" ||
        !/^\/articles\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(parsedUrl.pathname)
      ) {
        throw new Error("Blog RSS item has an unexpected article URL");
      }

      const timestamp = Date.parse(pubDate);
      if (!Number.isFinite(timestamp)) {
        throw new Error("Blog RSS item has an invalid publication date");
      }

      return {
        title,
        url: parsedUrl.href,
        pubDate: new Date(timestamp).toISOString(),
      };
    },
  );

  const seenUrls = new Set<string>();
  for (const article of articles) {
    if (seenUrls.has(article.url)) {
      throw new Error(`Blog RSS contains duplicate article URL ${article.url}`);
    }
    seenUrls.add(article.url);
  }

  return articles.sort(
    (left, right) => Date.parse(right.pubDate) - Date.parse(left.pubDate),
  );
}

export async function getLatestBlogArticles(): Promise<BlogArticle[]> {
  const response = await fetch(blogFeedUrl, {
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Could not load the blog RSS feed (${response.status})`);
  }

  return parseBlogFeed(await response.text()).slice(0, 3);
}
