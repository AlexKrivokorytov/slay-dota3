import { z } from 'zod';

export class ApiClientError extends Error {
  constructor(public readonly kind: 'network' | 'http' | 'format', message: string, public readonly status?: number) { super(message); }
}

export async function parseApiResponse<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  let data: unknown;
  try { data = await response.json(); }
  catch { throw new ApiClientError(response.ok ? 'format' : 'http', 'Сервер вернул некорректный ответ.', response.status); }
  if (!response.ok) {
    const error = z.object({ error: z.string() }).safeParse(data);
    throw new ApiClientError('http', error.success ? error.data.error : 'Запрос не выполнен.', response.status);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiClientError('format', 'Формат ответа сервера изменился. Обновите страницу.', response.status);
  return parsed.data;
}

export async function requestApi<T>(url: string, schema: z.ZodType<T>, options?: RequestInit): Promise<T> {
  return parseApiResponse(await fetchApiResponse(url, options), schema);
}

export async function fetchApiResponse(url: string, options?: RequestInit): Promise<Response> {
  let response: Response;
  try { response = await fetch(url, options); }
  catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiClientError('network', 'Не удалось связаться с сервером. Проверьте подключение.');
  }
  return response;
}
