function loadResumeFrame(frame, url) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error("The printable layout took too long to load."));
    }, 30000);
    frame.onload = () => {
      clearTimeout(timeout);
      resolve();
    };
    frame.onerror = () => {
      clearTimeout(timeout);
      reject(new Error("The printable layout could not be loaded."));
    };
    frame.src = url;
    document.body.append(frame);
  });
}

async function downloadResumePdf(link) {
  const frame = document.createElement("iframe");
  frame.title = "PDF export layout";
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1040px;height:900px;border:0;";
  let blobUrl;
  try {
    await loadResumeFrame(frame, link.href);
    const { createResumePdf } = await import("./pdf-engine.js");
    const blob = await createResumePdf(frame.contentDocument);
    blobUrl = URL.createObjectURL(blob);
    const download = document.createElement("a");
    download.href = blobUrl;
    download.download = link.dataset.pdfFilename;
    document.body.append(download);
    download.click();
    download.remove();
    // Let the browser start reading the Blob before releasing its URL.
    await new Promise(resolve => setTimeout(resolve, 1000));
  } finally {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    frame.remove();
  }
}

document.querySelectorAll("[data-resume-pdf]").forEach(link => {
  link.addEventListener("click", async event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.getAttribute("aria-busy") === "true") return;
    const status = link.parentElement.querySelector("[data-pdf-status]");
    link.setAttribute("aria-busy", "true");
    status.textContent = "Generating PDF...";
    status.setAttribute("role", "status");
    try {
      await downloadResumePdf(link);
      status.textContent = "PDF ready.";
    } catch (error) {
      status.setAttribute("role", "alert");
      status.textContent = `PDF generation failed: ${error.message} You can also use /print and Save as PDF.`;
    } finally {
      link.removeAttribute("aria-busy");
    }
  });
});
