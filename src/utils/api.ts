export class ApiError extends Error {
  status: number;
  code?: string;
  note?: string | null;
  fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    status: number,
    options?: {
      code?: string;
      note?: string | null;
      fieldErrors?: Record<string, string>;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = options?.code;
    this.note = options?.note;
    this.fieldErrors = options?.fieldErrors;
  }
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') ?? '';
  let data: Record<string, unknown> | null = null;
  if (contentType.includes('application/json')) {
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!response.ok || data === null) {
    const errorMsg =
      (data && typeof data.error === 'string' && data.error) ||
      'সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।';
    throw new ApiError(errorMsg, response.status || 500, {
      code: data && typeof data.code === 'string' ? data.code : undefined,
      note: data && typeof data.note === 'string' ? data.note : null,
      fieldErrors:
        data && typeof data.fieldErrors === 'object' && data.fieldErrors !== null
          ? (data.fieldErrors as Record<string, string>)
          : undefined,
    });
  }

  return data as T;
}
