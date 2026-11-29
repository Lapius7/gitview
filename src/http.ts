import { GvError } from "./model.ts";

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export interface HttpOpts {
  fetch?: FetchFn;
  headers?: Record<string, string>;
  /** レート制限・認証エラー時の説明に使うサイト名 */
  label: string;
  tokenEnv: string;
  hasToken: boolean;
}

export interface Resp<T> {
  data: T;
  headers: Headers;
  status: number;
}

export class Http {
  private f: FetchFn;
  constructor(private o: HttpOpts) {
    this.f = o.fetch ?? ((u, i) => fetch(u, i));
  }

  async get<T = unknown>(url: string, headers: Record<string, string> = {}, raw = false): Promise<Resp<T>> {
    let res: Response;
    try {
      res = await this.f(url, {
        headers: { "user-agent": "gitview-cli", ...this.o.headers, ...headers },
        signal: AbortSignal.timeout(20000),
      });
    } catch (e) {
      throw new GvError(`${this.o.label} に接続できません: ${(e as Error).message}`, "ネットワークとホスト名を確認してください");
    }
    if (!res.ok) throw await this.fail(res, url);
    const data = (raw ? await res.text() : await res.json().catch(() => null)) as T;
    return { data, headers: res.headers, status: res.status };
  }

  private async fail(res: Response, url: string): Promise<GvError> {
    const remaining = res.headers.get("x-ratelimit-remaining");
    const reset = res.headers.get("x-ratelimit-reset") ?? res.headers.get("ratelimit-reset");
    const retry = res.headers.get("retry-after");
    const limited = res.status === 429 || (res.status === 403 && (remaining === "0" || retry));
    if (limited) {
      let when = "";
      if (reset) {
        const t = Number(reset) * 1000;
        const mins = Math.max(1, Math.ceil((t - Date.now()) / 60000));
        when = `約 ${mins} 分後にリセットされます。`;
      } else if (retry) when = `${retry} 秒後に再試行できます。`;
      const hint = this.o.hasToken
        ? "トークンの上限に達しています。"
        : `${this.o.tokenEnv} を設定すると上限が大きく上がります。`;
      return new GvError(`${this.o.label} の API レート制限に達しました。${when}`, hint);
    }
    if (res.status === 401) return new GvError(`${this.o.label} の認証に失敗しました(トークンが無効です)`, `${this.o.tokenEnv} を確認してください`);
    if (res.status === 404 || res.status === 403)
      return new GvError(`見つかりません: ${new URL(url).pathname}`, this.o.hasToken ? undefined : `非公開のものは ${this.o.tokenEnv} が必要です`);
    return new GvError(`${this.o.label} が HTTP ${res.status} を返しました: ${new URL(url).pathname}`);
  }

  /** Link ヘッダの rel=last のページ番号(per_page=1 で件数を数えるために使う) */
  static lastPage(h: Headers): number | null {
    const m = h.get("link")?.match(/[?&]page=(\d+)[^>]*>;\s*rel="last"/);
    return m ? Number(m[1]) : null;
  }
}
