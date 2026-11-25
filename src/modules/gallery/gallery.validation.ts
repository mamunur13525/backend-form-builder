import { z } from "zod";
import { GALLERY_MEDIA_TYPES, GALLERY_SOURCES } from "../../models/GalleryItem";

export const saveGalleryItemSchema = {
  body: z.object({
    url: z.string().trim().min(1, "Image URL is required").max(2048),
    thumbnailUrl: z.string().trim().max(2048).optional(),
    fileId: z.string().trim().max(255).optional(),
    name: z.string().trim().max(255).optional(),
    source: z.enum(GALLERY_SOURCES).optional(),
    mediaType: z.enum(GALLERY_MEDIA_TYPES).optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  }),
};

export const deleteGalleryItemSchema = {
  params: z.object({
    id: z.string().min(1, "Gallery item ID is required"),
  }),
};
