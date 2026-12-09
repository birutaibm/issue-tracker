import { asyncHandler } from '../middleware/asyncHandler.js';
import type { Request } from 'express';
import {
  uploadAttachment,
  listAttachmentsByCardIdWithContent,
  getAttachment,
  deleteAttachmentService,
} from '../../services/attachmentService.js';

type MulterRequest = Request & {
  file?: Express.Multer.File;
};

export const upload = asyncHandler(async (req: MulterRequest, res) => {
  const cardId = Number(req.params.cardId);
  if (!cardId) {
    return res.status(400).json({ error: 'Card id is required' });
  }

  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'File is required' });
  }

  const { buffer, originalname, mimetype } = file;
  const attachment = await uploadAttachment(cardId, buffer, originalname, mimetype);

  const download_url = `/api/cards/${cardId}/attachments/${attachment.id}`;
  return res.status(201).json({
    ...attachment,
    download_url,
  });
});

export const list = asyncHandler(async (req, res) => {
  const cardId = Number(req.params.cardId);
  const attachments = await listAttachmentsByCardIdWithContent(cardId);
  return res.json(
    attachments.map((attachment) => ({
      ...attachment,
      download_url: `/api/cards/${cardId}/attachments/${attachment.id}`,
    }))
  );
});

export const serve = asyncHandler(async (req, res) => {
  const attachmentId = Number(req.params.attachmentId);
  const result = await getAttachment(attachmentId);
  if (!result) {
    return res.status(404).json({ error: 'Attachment not found' });
  }

  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Content-Disposition', 'inline');
  res.sendFile(result.path);
});

export const remove = asyncHandler(async (req, res) => {
  const attachmentId = Number(req.params.attachmentId);

  const deleted = await deleteAttachmentService(attachmentId);
  if (!deleted) {
    return res.status(404).json({ error: 'Attachment not found' });
  }

  res.status(204).send();
});
