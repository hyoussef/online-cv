import pdfMake from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import htmlToPdfmake from "html-to-pdfmake";

pdfMake.addVirtualFileSystem(fonts);

const pointsPerPixel = 0.75;

function getPdfColor(cssColor) {
  const components = cssColor.match(/[\d.]+/g);
  if (!components || components.length < 3) throw new Error("The theme colour could not be read.");
  return `#${components.slice(0, 3).map(value => Number(value).toString(16).padStart(2, "0")).join("")}`;
}

async function createPortraitImage(image, accent) {
  await image.decode();
  const style = image.ownerDocument.defaultView.getComputedStyle(image);
  const canvas = image.ownerDocument.createElement("canvas");
  canvas.width = 360;
  canvas.height = 360;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser cannot render the portrait.");
  const size = Math.min(image.naturalWidth, image.naturalHeight);
  const position = style.objectPosition.split(" ");
  const x = (image.naturalWidth - size) * parseFloat(position[0]) / 100;
  const y = (image.naturalHeight - size) * parseFloat(position[1]) / 100;
  context.beginPath();
  context.arc(180, 180, 178, 0, Math.PI * 2);
  context.fillStyle = "#ffffff";
  context.fill();
  context.lineWidth = 5;
  context.strokeStyle = accent;
  context.globalAlpha = 0.55;
  context.stroke();
  context.globalAlpha = 1;
  context.save();
  context.beginPath();
  context.arc(180, 180, 160, 0, Math.PI * 2);
  context.clip();
  context.filter = style.filter;
  context.drawImage(image, x, y, size, size, 20, 20, 320, 320);
  context.restore();
  return canvas.toDataURL("image/png");
}

/** Draws each contact icon (a webfont glyph) to a PNG, because pdfmake cannot use the page's icon font. */
async function createContactIcons(root) {
  const icons = new Map();
  const view = root.ownerDocument.defaultView;
  for (const item of root.querySelectorAll(".contact-list li")) {
    const icon = item.querySelector("i.fas, i.fab, i.far");
    if (!icon) continue;
    const glyph = view.getComputedStyle(icon, "::before");
    const character = glyph.content.replace(/^["']|["']$/g, "");
    const font = `${glyph.fontWeight} 52px ${glyph.fontFamily}`;
    await root.ownerDocument.fonts.load(font, character);
    const canvas = root.ownerDocument.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser cannot render the contact icons.");
    context.font = font;
    context.fillStyle = view.getComputedStyle(icon).color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(character, 32, 34);
    icons.set(item, canvas.toDataURL("image/png"));
  }
  return icons;
}

function createDot(accent) {
  return { width: 8, canvas: [{ type: "ellipse", x: 2, y: 5, r1: 1.8, r2: 1.8, color: accent }] };
}

function takeMargin(ret) {
  const margin = ret.margin;
  ret.margin = [0, 0, 0, 0];
  return margin;
}

function withIcon(ret, icon) {
  const margin = takeMargin(ret);
  return { columns: [{ width: 10, image: icon, fit: [10, 10], margin: [0, 0.5, 0, 0] }, { width: "*", stack: [ret] }],
    columnGap: 7, margin, unbreakable: true, nodeName: ret.nodeName };
}

function withDot(ret, accent) {
  const margin = takeMargin(ret);
  return { columns: [createDot(accent), { width: "*", stack: [ret] }], columnGap: 5, margin, unbreakable: true, nodeName: ret.nodeName };
}

/**
 * Recreates the web timeline: a ring, then a rail that starts right under it.
 * pdfmake paints table borders over cell content, so the ring sits in its own borderless row and the
 * bordered content row is pulled up beside it. A rail running through the ring would otherwise show.
 */
function withTimeline(ret, railColor, accent, paper) {
  const margin = takeMargin(ret);
  const ringSize = 8;
  const noBorder = [false, false, false, false];
  const ring = { type: "ellipse", x: -13.4, y: ringSize / 2, r1: 3.2, r2: 3.2, color: paper, lineWidth: 1.6, lineColor: accent };
  // Zero-width rectangle that fixes the ring row's height at the ring's full size.
  const spacer = { type: "rect", x: 0, y: 0, w: 0.1, h: ringSize, color: paper };
  return {
    table: {
      widths: ["*"],
      headerRows: 1,
      keepWithHeaderRows: 1,
      body: [
        [{ canvas: [spacer, ring], border: noBorder }],
        [{ stack: [ret], margin: [0, -ringSize, 0, 0], border: [true, false, false, false] }]
      ]
    },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: index => index === 0 ? 1.2 : 0,
      vLineColor: () => railColor,
      paddingLeft: () => 13, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0
    },
    unbreakable: ret.unbreakable,
    margin,
    nodeName: ret.nodeName
  };
}

function convertResumeElement(element, portrait, accent, icons = new Map()) {
  const view = element.ownerDocument.defaultView;
  const editorial = element.ownerDocument.body.classList.contains("theme-editorial");
  const ats = element.ownerDocument.body.classList.contains("theme-ats");
  const paper = getPdfColor(view.getComputedStyle(element.ownerDocument.querySelector(".main-wrapper")).backgroundColor);
  const clone = element.cloneNode(true);
  const originals = [element, ...element.querySelectorAll("*")];
  const copies = [clone, ...clone.querySelectorAll("*")];

  originals.forEach((original, index) => {
    const copy = copies[index];
    const style = view.getComputedStyle(original);
    copy.removeAttribute("style");
    for (const property of ["color", "font-weight", "font-style"]) {
      copy.style.setProperty(property, style.getPropertyValue(property));
    }
    let fontSize = Math.max(editorial ? 7.5 : 8, Math.min(editorial ? (original.closest(".main-wrapper") ? 8.6 : 9) : 8, parseFloat(style.fontSize) * pointsPerPixel));
    if (original.matches(".name, .ats-name")) fontSize = 24;
    if (original.matches(".tagline, .ats-title")) fontSize = 10;
    copy.style.fontSize = `${fontSize}pt`;
    const margin = original.matches(".item, .container-block, .skills-section")
      ? [Math.min(6, parseFloat(style.paddingLeft) * pointsPerPixel), 0,
        Math.min(12, parseFloat(style.paddingRight) * pointsPerPixel), 0] : [0, 0, 0, 0];
    const gapLimit = 3;
    margin[1] = Math.min(gapLimit, parseFloat(style.marginTop) * pointsPerPixel);
    margin[3] = Math.min(gapLimit, parseFloat(style.marginBottom) * pointsPerPixel);
    if (original.matches(".container-block, .skills-section")) margin[3] = editorial ? 4 : 8;
    if (editorial && original.matches(".container-block, .skills-section")) { margin[0] = 16; margin[2] = 12; }
    if (original.matches(".section")) margin[3] = editorial ? 9 : 4;
    if (original.matches("li")) margin[3] = editorial ? 1.5 : 0.5;
    if (editorial && original.matches("li > p")) { margin[1] = 0; margin[3] = 0; }
    if (editorial && original.matches(".main-wrapper ul")) { margin[1] = 0; margin[3] = 0; }
    if (editorial && original.matches(".sidebar-wrapper .item, .contact-list li, .interests-list li")) margin[3] = 7;
    if (editorial && original.matches(".container-block-title, .sidebar-wrapper .section-title")) margin[3] = 8;
    if (editorial && original.matches(".main-wrapper .section-title")) margin[3] = 4;
    if (editorial && original.matches(".main-wrapper .item")) {
      margin[0] = 0;
      margin[3] = 4;
      copy.dataset.pdfTimeline = getPdfColor(view.getComputedStyle(original, "::after").backgroundColor);
    }
    if (editorial && original.matches(".skills-section .item, .interests-list li")) {
      margin[0] = 0;
      copy.dataset.pdfDot = "true";
    }
    if (icons.has(original)) copy.dataset.pdfIcon = icons.get(original);
    copy.dataset.pdfmake = JSON.stringify({ margin });
    if (style.textTransform === "uppercase") {
      copy.childNodes.forEach(node => {
        if (node.nodeType === 3) node.textContent = node.textContent.toUpperCase();
      });
    }
    if (original.tagName === "A") {
      const href = original.getAttribute("href");
      if (href && /^(https?:|mailto:|tel:)/.test(original.href)) {
        copy.setAttribute("href", original.href);
      } else {
        copy.removeAttribute("href");
      }
    }
    if (original.tagName === "IMG" && portrait) {
      copy.src = portrait;
      copy.style.width = `${Math.min(parseFloat(style.width), 170)}px`;
      copy.style.height = copy.style.width;
    }
  });
  clone.querySelectorAll(".fa-stack, i.fas, i.fab, i.far, .pdf, .remove-container, script, [data-pdf-status]")
    .forEach(node => node.remove());
  clone.querySelectorAll(".skills-section .level-title").forEach(node => {
    const match = node.textContent.match(/^([^:]{2,40}:)\s*(.*)$/);
    if (!match) return;
    const label = element.ownerDocument.createElement("strong");
    label.textContent = match[1];
    node.replaceChildren(label, ` ${match[2]}`);
  });
  clone.querySelectorAll(".ats-contact > *:not(:last-child)")
    .forEach(node => node.after(" | "));
  const walker = element.ownerDocument.createTreeWalker(clone, view.NodeFilter.SHOW_TEXT);
  const blankNodes = [];
  const inlineTags = ["A", "SPAN", "STRONG", "B", "EM", "I", "SMALL"];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const betweenInlineElements = inlineTags.includes(node.previousSibling?.nodeName) &&
      inlineTags.includes(node.nextSibling?.nodeName);
    if (!node.textContent.trim() && !betweenInlineElements) blankNodes.push(node);
  }
  blankNodes.forEach(node => node.remove());

  return htmlToPdfmake(clone.outerHTML, {
    window: view,
    removeExtraBlanks: true,
    defaultStyles: Object.fromEntries(["div", "p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li"]
      .map(tag => [tag, { margin: [0, 0, 0, 0], marginBottom: 0 }]).concat([["a", { decoration: null }]])),
    customTag({ element: node, ret }) {
      ret.lineHeight = editorial ? 1.1 : 1.05;
      // Character spacing splits words into single letters for text extraction, so the ATS theme skips it.
      if (node.matches(".name")) ret.characterSpacing = 1.5;
      if (node.matches(".tagline")) { ret.characterSpacing = 1; ret.bold = true; }
      if (node.matches(".ats-title")) ret.bold = true;
      if (node.matches(".job-title, .degree, .cert-title")) ret.fontSize = editorial ? 10 : 9.5;
      if (node.matches(".time")) { ret.color = accent; ret.bold = true; }
      if (node.matches("ul:not(.list-unstyled)")) ret.markerColor = accent;
      if (node.matches(".section-title, .container-block-title")) {
        const margin = ret.margin;
        if (!ats) ret.characterSpacing = 1.2;
        ret.color = accent;
        ret.margin = [0, 0, 0, 0];
        return {
          stack: [ret, { canvas: [{ type: "line", x1: 0, y1: 0, x2: 26, y2: 0, lineWidth: 1.5, lineColor: accent }],
            margin: [0, 3, 0, 0] }],
          headlineLevel: 1,
          unbreakable: true,
          margin
        };
      }
      if (node.matches(".item, .meta, .container-block, li")) ret.unbreakable = true;
      if (node.matches(".skills-section .item")) ret.markerColor = accent;
      if (node.matches(".experiences-section .item")) ret.unbreakable = false;
      if (node.matches(".time")) ret.noWrap = true;
      // Keep each role's metadata with its opening paragraph, not the whole role.
      if (node.matches(".item") && node.firstElementChild?.matches(".meta") &&
          ret.stack?.[1]?.stack?.[0]?.nodeName === "P") {
        const [metadata, details, ...remaining] = ret.stack;
        const firstParagraph = details.stack.shift();
        ret.stack = [{ stack: [metadata, firstParagraph], unbreakable: true }, details, ...remaining];
      }
      if (node.matches(".upper-row, .second-upper-row") && ret.stack) {
        ret.columns = ret.stack.filter(child => child.text !== " ");
        delete ret.stack;
        ret.columnGap = 8;
        ret.columns.forEach((column, index) => {
          column.width = index === 0 ? "*" : "auto";
          if (index > 0) column.alignment = "right";
        });
      }
      if (node.classList.contains("list-unstyled") && ret.ul) {
        ret.stack = ret.ul;
        delete ret.ul;
      }
      if (node.dataset.pdfIcon) return withIcon(ret, node.dataset.pdfIcon);
      if (node.dataset.pdfDot) return withDot(ret, accent);
      if (node.dataset.pdfTimeline) return withTimeline(ret, node.dataset.pdfTimeline, accent, paper);
      return ret;
    }
  });
}

/** Builds the PDF layout from the selected theme's rendered resume. */
export async function buildResumePdfDefinition(document) {
  await document.fonts.ready;
  const view = document.defaultView;
  const wrapper = document.querySelector(".wrapper");
  const main = document.querySelector(".main-wrapper");
  if (!wrapper || !main) throw new Error("The resume layout is missing.");

  const theme = document.body.className;
  const editorial = theme.includes("theme-editorial");
  const ats = theme.includes("theme-ats");
  const image = wrapper.querySelector(".avatar");
  const accent = getPdfColor(view.getComputedStyle(main.querySelector(".section-title") || main).color);
  const portrait = image ? await createPortraitImage(image, accent) : null;
  const sidebar = wrapper.querySelector(".sidebar-wrapper");
  const icons = sidebar ? await createContactIcons(sidebar) : new Map();
  const content = [];
  const mainStyle = view.getComputedStyle(main);
  let background;

  if (editorial) {
    const header = wrapper.querySelector(".profile-header");
    const identity = header.querySelector(".identity-panel");
    const headerColor = getPdfColor(view.getComputedStyle(header).backgroundColor);
    const sidebarColor = getPdfColor(view.getComputedStyle(sidebar).backgroundColor);
    const paperColor = getPdfColor(mainStyle.backgroundColor);
    content.push({
      unbreakable: true,
      table: {
        widths: ["4%", "30%", "66%"],
        body: [[
          { text: "", fillColor: headerColor },
          { stack: portrait ? [{ image: portrait, fit: [88, 88], alignment: "center" }] : [],
            margin: [12, 14, 12, 14], fillColor: headerColor },
          { stack: convertResumeElement(identity, portrait, accent),
            margin: [10, 10, 22, 10], fillColor: headerColor }
        ]]
      },
      layout: {
        hLineWidth: () => 0, vLineWidth: () => 0,
        paddingLeft: () => 0, paddingRight: () => 0,
        paddingTop: () => 0, paddingBottom: () => 0
      }
    });
    content.push({ columns: [
      { width: "4%", text: "" },
      { width: "30%", stack: convertResumeElement(sidebar, portrait, accent, icons), margin: [0, 12, 0, 0] },
      { width: "66%", stack: convertResumeElement(main, portrait, accent), margin: [8, 10, 18, 0] }
    ] });
    background = (_page, size) => ({ canvas: [
      { type: "rect", x: 0, y: 0, w: size.width, h: size.height, color: paperColor },
      { type: "rect", x: size.width * 0.04, y: 0, w: size.width * 0.3, h: size.height, color: sidebarColor }
    ] });
  } else if (ats) {
    content.push({ stack: convertResumeElement(wrapper.querySelector(".ats-header"), portrait, accent), unbreakable: true });
    content.push(...convertResumeElement(main, portrait, accent));
  } else {
    const sidebarFirst = Number(view.getComputedStyle(sidebar).order) < Number(mainStyle.order);
    const columns = [
      { width: "*", stack: convertResumeElement(main, portrait, accent), margin: [12, 8, 12, 8] },
      { width: 146, stack: convertResumeElement(sidebar, portrait, accent, icons), margin: [8, 8, 8, 8] }
    ];
    if (sidebarFirst) columns.reverse();
    content.push({ columns });
    const sidebarColor = getPdfColor(view.getComputedStyle(sidebar).backgroundColor);
    background = (_page, size) => ({ canvas: [
      { type: "rect", x: sidebarFirst ? 24 : size.width - 24 - 146,
        y: 0, w: 146, h: size.height, color: sidebarColor }
    ] });
  }

  const name = wrapper.querySelector(".name, .ats-name")?.textContent.trim();
  const definition = {
    info: { title: document.title, author: name, subject: "Professional resume" },
    pageSize: "A4",
    pageMargins: editorial ? [0, 16, 0, 16] : [24, 24, 24, 24],
    defaultStyle: { font: "Roboto", fontSize: 8.5, lineHeight: 1.1, color: getPdfColor(mainStyle.color) },
    content,
    background,
    compress: true,
    pageBreakBefore(node, container) {
      return node.headlineLevel === 1 && container.getFollowingNodesOnPage().length === 0;
    }
  };
  return definition;
}

/** Generates a searchable A4 PDF with embedded fonts and theme-based styling. */
export async function createResumePdf(document) {
  const definition = await buildResumePdfDefinition(document);
  return pdfMake.createPdf(definition).getBlob();
}
