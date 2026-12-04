(() => {
  const MAX_SIDE = 1600;
  const JPEG_QUALITY = 0.82;
  const MIN_BYTES = 400 * 1024;
  const resending = new WeakSet();

  if (!window.createImageBitmap || !window.DataTransfer) return;

  function needsShrink(file) {
    return file.size > MIN_BYTES && /^image\/(jpeg|png|webp)$/.test(file.type);
  }

  async function shrink(file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    // PNG stays PNG so transparent logos do not get a black background.
    const type = file.type === "image/png" ? "image/png" : "image/jpeg";
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, JPEG_QUALITY));
    if (!blob || blob.size >= file.size) return file;
    const name = type === "image/jpeg" ? file.name.replace(/\.(jpe?g|webp)$/i, "") + ".jpg" : file.name;
    return new File([blob], name, { type, lastModified: file.lastModified });
  }

  // Capture on document runs before Decap's React handlers, which listen lower in the tree.
  document.addEventListener("change", (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.type !== "file" || resending.has(input)) return;
    const selected = Array.from(input.files || []);
    if (!selected.some(needsShrink)) return;
    event.stopImmediatePropagation();
    Promise.all(selected.map((file) => (needsShrink(file) ? shrink(file).catch(() => file) : file)))
      .catch(() => selected)
      .then((out) => {
        try {
          const transfer = new DataTransfer();
          out.forEach((file) => transfer.items.add(file));
          input.files = transfer.files;
        } catch {
          // The original selection stays on the input and goes to Decap unchanged.
        }
        resending.add(input);
        try {
          input.dispatchEvent(new Event("change", { bubbles: true }));
        } finally {
          resending.delete(input);
        }
      });
  }, true);
})();
