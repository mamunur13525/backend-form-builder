import mongoose from "mongoose";
import path from "path";
import { Form } from "../../models/Form";
import {
  GalleryItem,
  GalleryMediaType,
  GallerySource,
  IGalleryItem,
} from "../../models/GalleryItem";
import { ApiError } from "../../utils/ApiError";
import { httpStatus } from "../../constants/httpStatus";

export interface SaveGalleryItemInput {
  url: string;
  thumbnailUrl?: string;
  fileId?: string;
  name?: string;
  source?: GallerySource;
  mediaType?: GalleryMediaType;
  mimeType?: string;
  width?: number;
  height?: number;
}

export interface GalleryItemResponse {
  id: string;
  url: string;
  thumbnailUrl: string;
  fileId: string;
  name: string;
  source: GallerySource;
  mediaType: GalleryMediaType;
  width?: number;
  height?: number;
  lastUsedAt: Date;
  createdAt: Date;
}

export const inferGalleryMediaType = (
  url: string,
  mimeType?: string,
  name?: string
): GalleryMediaType => {
  const mime = (mimeType || "").toLowerCase();
  if (mime === "image/gif") return "gif";
  if (mime === "image/svg+xml" || mime.includes("icon")) return "icon";

  const candidate = `${url} ${name || ""}`.toLowerCase();
  if (/\.gif(\?|#|\s|$)/i.test(candidate)) return "gif";
  if (/\.(svg|ico)(\?|#|\s|$)/i.test(candidate)) return "icon";
  return "image";
};

const inferImageName = (url: string, fallbackName?: string): string => {
  const trimmed = (fallbackName || "").trim();
  if (trimmed) return trimmed;

  try {
    const parsed = new URL(url, "http://localhost");
    const base = path.basename(parsed.pathname);
    if (base && base !== "/") {
      return decodeURIComponent(base).slice(0, 120);
    }
  } catch {
    // Fall through to default label
  }

  return "Cover image";
};

const serializeGalleryItem = (item: Pick<
  IGalleryItem,
  "_id" | "url" | "thumbnailUrl" | "fileId" | "name" | "source" | "mediaType" | "width" | "height" | "lastUsedAt" | "createdAt"
>): GalleryItemResponse => ({
  id: item._id.toString(),
  url: item.url,
  thumbnailUrl: item.thumbnailUrl || item.url,
  fileId: item.fileId || "",
  name: item.name || "Cover image",
  source: item.source,
  mediaType: item.mediaType,
  width: item.width,
  height: item.height,
  lastUsedAt: item.lastUsedAt,
  createdAt: item.createdAt,
});

export const recordGalleryItem = async (
  userId: string,
  input: SaveGalleryItemInput
): Promise<GalleryItemResponse> => {
  const url = input.url.trim();
  if (!url) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Image URL is required");
  }

  const userObjectId = new mongoose.Types.ObjectId(userId);
  const mediaType =
    input.mediaType || inferGalleryMediaType(url, input.mimeType, input.name);
  const name = inferImageName(url, input.name);
  const thumbnailUrl = (input.thumbnailUrl || url).trim();
  const source: GallerySource = input.source || "cover";

  const existing =
    (await GalleryItem.findOne({ userId: userObjectId, url })) ||
    (input.fileId?.trim()
      ? await GalleryItem.findOne({ userId: userObjectId, fileId: input.fileId.trim() })
      : null);
  if (existing) {
    existing.removed = false;
    existing.lastUsedAt = new Date();
    existing.url = url;
    if (thumbnailUrl) existing.thumbnailUrl = thumbnailUrl;
    if (input.fileId) existing.fileId = input.fileId;
    if (input.name?.trim()) existing.name = input.name.trim();
    if (input.mediaType) existing.mediaType = input.mediaType;
    if (input.source === "upload" || input.source === "link") {
      existing.source = input.source;
    }
    if (typeof input.width === "number") existing.width = input.width;
    if (typeof input.height === "number") existing.height = input.height;
    await existing.save();
    return serializeGalleryItem(existing);
  }

  const created = await GalleryItem.create({
    userId: userObjectId,
    url,
    thumbnailUrl,
    fileId: input.fileId || "",
    name,
    source,
    mediaType,
    width: input.width,
    height: input.height,
    removed: false,
    lastUsedAt: new Date(),
  });

  return serializeGalleryItem(created);
};

/**
 * Discovers any cover images already saved on forms created by this user so
 * images used prior to "My Gallery" appear immediately without duplication.
 * Items previously removed from My Gallery (`removed: true`) are skipped.
 */
const syncExistingFormCoverImages = async (userId: string): Promise<void> => {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const forms = await Form.find({ createdBy: userObjectId })
    .select("pages.coverImage pages.blocks.coverImage endPages.coverImage updatedAt")
    .lean();

  const candidates = new Map<
    string,
    { url: string; fileId: string; name: string; lastUsedAt: Date }
  >();

  for (const form of forms) {
    const usedAt = form.updatedAt ? new Date(form.updatedAt) : new Date();
    const covers: Array<{ url?: string; fileId?: string; alt?: string } | undefined> = [];

    for (const page of form.pages || []) {
      if (page?.coverImage?.url) covers.push(page.coverImage);
      for (const block of page?.blocks || []) {
        if (block?.coverImage?.url) covers.push(block.coverImage);
      }
    }
    for (const endPage of form.endPages || []) {
      if (endPage?.coverImage?.url) covers.push(endPage.coverImage);
    }

    for (const cover of covers) {
      const url = cover?.url?.trim();
      if (!url || candidates.has(url)) continue;
      candidates.set(url, {
        url,
        fileId: cover?.fileId?.trim() || "",
        name: inferImageName(url, cover?.alt),
        lastUsedAt: usedAt,
      });
    }
  }

  if (candidates.size === 0) return;

  const fileIds = Array.from(candidates.values())
    .map((c) => c.fileId)
    .filter(Boolean);
  const existing = await GalleryItem.find({
    userId: userObjectId,
    $or: [
      { url: { $in: Array.from(candidates.keys()) } },
      ...(fileIds.length > 0 ? [{ fileId: { $in: fileIds } }] : []),
    ],
  })
    .select("url fileId")
    .lean();

  const existingUrls = new Set(existing.map((doc) => doc.url));
  const existingFileIds = new Set(existing.map((doc) => doc.fileId).filter(Boolean));
  const missing = Array.from(candidates.values()).filter(
    (entry) => !existingUrls.has(entry.url) && (!entry.fileId || !existingFileIds.has(entry.fileId))
  );

  if (missing.length === 0) return;

  await GalleryItem.insertMany(
    missing.map((entry) => ({
      userId: userObjectId,
      url: entry.url,
      thumbnailUrl: entry.url,
      fileId: entry.fileId,
      name: entry.name,
      source: "cover" as const,
      mediaType: inferGalleryMediaType(entry.url, undefined, entry.name),
      removed: false,
      lastUsedAt: entry.lastUsedAt,
    })),
    { ordered: false }
  ).catch(() => {
    // Ignore benign duplicate race errors from concurrent GETs
  });
};

export const listGalleryItems = async (
  userId: string
): Promise<GalleryItemResponse[]> => {
  await syncExistingFormCoverImages(userId);

  const items = await GalleryItem.find({
    userId: new mongoose.Types.ObjectId(userId),
    removed: { $ne: true },
  })
    .sort({ lastUsedAt: -1, createdAt: -1 })
    .lean();

  return items.map(serializeGalleryItem);
};

export const removeGalleryItem = async (
  userId: string,
  itemId: string
): Promise<void> => {
  if (!mongoose.Types.ObjectId.isValid(itemId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid gallery item ID");
  }

  const item = await GalleryItem.findOne({
    _id: new mongoose.Types.ObjectId(itemId),
    userId: new mongoose.Types.ObjectId(userId),
  });

  if (!item || item.removed) {
    throw new ApiError(httpStatus.NOT_FOUND, "Gallery item not found");
  }

  item.removed = true;
  await item.save();
};
