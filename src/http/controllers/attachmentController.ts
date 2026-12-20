import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  uploadAttachment,
  listAttachmentsByCardId,
  getAttachment,
  deleteAttachment,
} from '../../services/attachmentService.js';
import { getAttachmentById } from '../../db/models/attachment.js';

export const upload = asyncHandler(async (req, res) => {
  const cardId = Number(req.params.cardId);
  const file = (req as Express.Request & { file?: Express.Multer.File }).file;

  if (!file) {
    return res.status(400).json({ error: 'No file provided' });
  }

  try {
    const attachment = await uploadAttachment(
      cardId,
      file.buffer,
      file.originalname,
      file.mimetype
    );
    attachment.download_url = `/api/cards/${cardId}/attachments/${attachment.id}`;
    return res.status(201).json(attachment);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('not found')) {
      return res.status(400).json({ error: message });
    }
    throw err;
  }
});

export const list = asyncHandler(async (req, res) => {
  const cardId = Number(req.params.cardId);
  const attachments = await listAttachmentsByCardId(cardId);
  return res.json(attachments);
});

export const serve = asyncHandler(async (req, res) => {
  const attachmentId = Number(req.params.attachmentId);
  const result = await getAttachment(attachmentId);
  if (!result) {
    return res.status(404).json({ error: 'Attachment not found' });
  }

  const isImage = String(result.mimeType).startsWith('image/');

  res.setHeader('Content-Type', result.mimeType);
  if (isImage) {
    // Inline permite exibir a imagem diretamente no navegador (<img src="...">)
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(result.originalFilename)}"`
    );
  } else {
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(result.originalFilename)}"`
    );
  }
  res.sendFile(result.path);
});

export const remove = asyncHandler(async (req, res) => {
  const cardId = Number(req.params.cardId);
  const attachmentId = Number(req.params.attachmentId);

  // Verifica se o attachment pertence ao card
  const attachment = await getAttachmentById(attachmentId);
  if (!attachment || attachment.card_id !== cardId) {
    return res.status(404).json({ error: 'Attachment not found' });
  }

  const deleted = await deleteAttachment(attachmentId);
  if (!deleted) {
    return res.status(404).json({ error: 'Attachment not found' });
  }

  return res.status(204).send();
});
