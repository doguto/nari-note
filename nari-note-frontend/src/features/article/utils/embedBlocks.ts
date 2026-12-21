export type EmbedLang = 'kifu' | 'bod';

export interface EmbedBlock {
  lang: EmbedLang;
  content: string;
}

export interface EmbedBlockRange extends EmbedBlock {
  start: number;
  end: number;
  headerEnd: number;
}

const EMBED_BLOCK_PATTERN = /^```(kifu|bod)[ \t]*\n([\s\S]*?)\n```[ \t]*$/gm;

export function findEmbedBlocks(text: string): EmbedBlockRange[] {
  return Array.from(text.matchAll(EMBED_BLOCK_PATTERN), (m) => ({
    lang: m[1] as EmbedLang,
    content: m[2],
    start: m.index,
    end: m.index + m[0].length,
    headerEnd: m.index + m[0].indexOf('\n'),
  }));
}

export function embedBlockText(lang: EmbedLang, content: string): string {
  return `\`\`\`${lang}\n${content}\n\`\`\``;
}
