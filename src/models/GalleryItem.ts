import mongoose, { Schema, Document } from "mongoose";

export const GALLERY_MEDIA_TYPES = ["image", "gif", "icon"] as const;
export type GalleryMediaType = (typeof GALLERY_MEDIA_TYPES)[number];

export const GALLERY_SOURCES = ["upload", "link", "cover", "unsplash"] as const;
export type GallerySource = (typeof GALLERY_SOURCES)[number];

export interface IGalleryItem extends Document {
  userId: mongoose.Types.ObjectId;
  url: string;
  thumbnailUrl: string;
  fileId: string;
  name: string;
  source: GallerySource;
  mediaType: GalleryMediaType;
  width?: number;
  height?: number;
  removed: boolean;
  lastUsedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const galleryItemSchema = new Schema<IGalleryItem>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    url: { type: String, required: true, trim: true },
    thumbnailUrl: { type: String, default: "", trim: true },
    fileId: { type: String, default: "", trim: true },
    name: { type: String, default: "", trim: true },
    source: {
      type: String,
      enum: GALLERY_SOURCES,
      default: "upload",
    },
    mediaType: {
      type: String,
      enum: GALLERY_MEDIA_TYPES,
      default: "image",
      index: true,
    },
    width: { type: Number },
    height: { type: Number },
    removed: { type: Boolean, default: false, index: true },
    lastUsedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

galleryItemSchema.index({ userId: 1, url: 1 }, { unique: true });
galleryItemSchema.index({ userId: 1, removed: 1, lastUsedAt: -1 });

export const GalleryItem = mongoose.model<IGalleryItem>("GalleryItem", galleryItemSchema);
