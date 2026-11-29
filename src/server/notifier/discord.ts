export interface DiscordEmbedOptions {
  title: string;
  description: string;
  color: number; // e.g. 0x22c55e (green), 0xf59e0b (amber), 0xef4444 (red), 0x3b82f6 (blue)
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
}

export async function sendDiscordWebhook(webhookUrl: string, embed: DiscordEmbedOptions): Promise<void> {
  if (!webhookUrl.trim()) return;

  const res = await fetch(webhookUrl.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'AI Usage Dashboard',
      embeds: [
        {
          title: embed.title,
          description: embed.description,
          color: embed.color,
          fields: embed.fields || [],
          timestamp: new Date().toISOString(),
        },
      ],
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Discord webhook failed (${res.status}): ${text.slice(0, 120)}`);
  }
}
