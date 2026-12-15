import { ProviderError } from "./settings";

export function localRequestError(request: Request): Response | null {
  const url = new URL(request.url);
  const host = request.headers.get("host") || url.host;
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (
    !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) ||
    (origin && origin !== `${url.protocol}//${host}`) ||
    (site && !["same-origin", "none"].includes(site))
  ) {
    return Response.json({ error: "请从本机 localhost 或 127.0.0.1 打开工作室。" }, { status: 403 });
  }
  if (request.method !== "GET" && request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return Response.json({ error: "请提交 JSON 数据。" }, { status: 415 });
  }
  return null;
}

export function settingsError(error: unknown) {
  if (error instanceof ProviderError) {
    return Response.json({ error: error.message }, { status: 400 });
  }
  return Response.json({ error: "无法处理模型设置，请检查本地服务和文件权限。" }, { status: 500 });
}
