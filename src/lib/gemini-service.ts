export interface TranslateAbstractResult {
  success: boolean;
  model: string;
  paragraphs: string[];
  body: string;
  keywords: string;
  paragraphCount: number;
}

export interface TidySectionResult {
  success: boolean;
  sectionId: string;
  model: string;
  paragraphs: string[];
  note: string;
  localFallback?: boolean;
}

export async function translateAbstractWithGemini(
  paragraphs: string[],
  keywords: string,
  options: { engine?: 'local'; signal?: AbortSignal; neonToken?: () => Promise<string> } = {},
): Promise<TranslateAbstractResult> {
  const headers = new Headers({'Content-Type':'application/json'});
  if(options.neonToken){headers.set('Authorization','Bearer '+await options.neonToken());headers.set('X-Zain-Auth-Provider','neon');}
  const res = await fetch('/api/gemini/translate-abstract', {
    method: 'POST',
    signal: options.signal,
    headers,
    ...(options.neonToken?{redirect:'error' as const,cache:'no-store' as const}:{}),
    body: JSON.stringify({ paragraphs, keywords, engine: options.engine }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Layanan penerjemahan abstrak belum berhasil. Silakan coba kembali.');
  }
  return data;
}

export async function tidySectionWithGemini(
  sectionId: string,
  sectionTitle: string,
  paragraphs: string[],
  articleTitle: string,
  signal?: AbortSignal
): Promise<TidySectionResult> {
  const res = await fetch('/api/gemini/tidy-section', {
    signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sectionId,
      sectionTitle,
      paragraphs,
      articleTitle,
    }),
  });

  const data = await res.json().catch(()=>({error:'Layanan perapian tidak mengembalikan JSON (HTTP '+res.status+').'}));
  if (!res.ok) {
    throw Object.assign(new Error(data.error || 'Perapian bagian naskah belum berhasil. Silakan coba kembali.'),{status:res.status});
  }
  return data;
}

export async function tidyArticleWithGemini(
  title: string,
  sections: { id: string; title: string; paragraphs: string[] }[]
): Promise<{ success: boolean; model: string; sections: any[] }> {
  const res = await fetch('/api/gemini/tidy-article', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, sections }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Perapian draf artikel belum berhasil. Silakan coba kembali.');
  }
  return data;
}
