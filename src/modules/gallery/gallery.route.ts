import { Router, Router as ExpressRouter } from "express";
import { authenticate } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import * as galleryController from "./gallery.controller";
import {
  saveGalleryItemSchema,
  deleteGalleryItemSchema,
} from "./gallery.validation";

const router: ExpressRouter = Router();

router.use(authenticate);

router.get("/", galleryController.listGalleryItems);
router.post("/", validate(saveGalleryItemSchema), galleryController.saveGalleryItem);
router.delete(
  "/:id",
  validate(deleteGalleryItemSchema),
  galleryController.removeGalleryItem
);

export default router;
