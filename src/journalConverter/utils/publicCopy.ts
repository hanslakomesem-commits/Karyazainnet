/** Keep internal provider and implementation names out of customer-facing messages. */
export function sanitizePublicServiceText(value: unknown): string {
  return String(value ?? '')
    .replace(/\b(?:Gemini(?:\s+Oregon)?|Oregon|OpenAI|ChatGPT|Claude|Anthropic|Vertex\s+AI|Google\s+AI\s+Studio|AI\s+Studio|Google|Grok|DeepSeek|Mistral|Qwen|Llama|OpenRouter|Groq|Cohere|Perplexity)\b/gi, 'layanan ZAIN.NET')
    .replace(/\bAI\b/gi, 'layanan penyusunan')
    .replace(/\bmesin(?:\s+ekstraktif)?\s+lokal\b/gi, 'sistem penyusunan')
    .replace(/\blokal\b/gi, '')
    .replace(/\b(?:API|SDK)\b/gi, 'layanan')
    .replace(/\bprovider\b/gi, 'penyedia layanan')
    .replace(/\bengine\b/gi, 'sistem')
    .replace(/\bfallback\b/gi, 'cadangan')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}
