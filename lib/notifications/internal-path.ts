export const notificationInternalPath = (data: Record<string, unknown> | null | undefined): string | null => {
  const path = data?.path
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') ? path : null
}
