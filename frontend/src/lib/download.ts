export async function downloadFile(url: string, fallbackName = "imagen") {
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event("auth:expired"));
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "No se pudo descargar la imagen.");
  }
  const blob = await response.blob();
  const filename = response.headers.get("content-disposition")?.match(/filename="([\w.-]+)"/)?.[1] || fallbackName;
  downloadBlob(blob, filename);
}

export function downloadBlob(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl; link.download = filename; document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
