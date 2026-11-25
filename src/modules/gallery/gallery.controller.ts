import { Request, Response, RequestHandler } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/ApiResponse";
import { httpStatus } from "../../constants/httpStatus";
import * as galleryService from "./gallery.service";

export const listGalleryItems: RequestHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const items = await galleryService.listGalleryItems(req.user!.userId);
    sendSuccess(res, items, "Gallery items retrieved successfully");
  }
);

export const saveGalleryItem: RequestHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const item = await galleryService.recordGalleryItem(req.user!.userId, req.body);
    sendSuccess(res, item, "Gallery item saved successfully", httpStatus.CREATED);
  }
);

export const removeGalleryItem: RequestHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    await galleryService.removeGalleryItem(
      req.user!.userId,
      req.params.id as string
    );
    sendSuccess(res, null, "Gallery item removed successfully");
  }
);
