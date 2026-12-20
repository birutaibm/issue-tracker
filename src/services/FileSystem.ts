import { promises as fs } from 'fs';
import { join, resolve, relative } from 'path';
import { Card, Project } from '../db/index.js';
import { Comment } from '../db/models/comment.js';

let baseDirOverride: string | null = null;

export function getBaseDir(): string {
  if (baseDirOverride) {
    return baseDirOverride;
  }
  const home = process.env.HOME || '';
  // If HOME already ends with 'issue-tracker', use it directly
  // Otherwise, append 'issue-tracker' to HOME
  if (home.endsWith('issue-tracker')) {
    return home;
  }
  return resolve(home, 'issue-tracker');
}

export function setBaseDirForTesting(dir: string): void {
  baseDirOverride = dir;
}

export function resetBaseDir(): void {
  baseDirOverride = null;
}

export function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function ensureUniqueSlug(
  baseSlug: string,
  checkFn: (slug: string) => Promise<boolean>
): Promise<string> {
  let slug = baseSlug;
  let counter = 1;
  while (await checkFn(slug)) {
    slug = `${baseSlug}-${counter}`;
    counter++;
  }
  return slug;
}

export async function ensureBaseDir(): Promise<void> {
  const baseDir = getBaseDir();
  try {
    await fs.access(baseDir);
  } catch {
    await fs.mkdir(baseDir, { recursive: true });
  }
}

export async function ensureProjectDirs(projectSlug: string): Promise<string> {
  const baseDir = getBaseDir();
  const projectPath = join('projects', projectSlug);
  const fullPath = resolve(baseDir, projectPath);
  await fs.mkdir(fullPath, { recursive: true });
  await fs.mkdir(join(fullPath, 'cards'), { recursive: true });
  return projectPath;
}

export function validatePath(requestedPath: string): string {
  const baseDir = getBaseDir();
  const fullPath = resolve(baseDir, requestedPath);
  const relativePath = relative(baseDir, fullPath);

  if (relativePath.startsWith('..') || fullPath.startsWith('..')) {
    throw new Error('Access denied: path traversal not allowed');
  }

  return fullPath;
}

export async function readCardFile(cardPath: string): Promise<string> {
  const fullPath = validatePath(cardPath);
  const content = await fs.readFile(fullPath, 'utf-8');
  return content;
}

export function getCommentsDir(cardPath: string): string {
  return cardPath.replace(/\.md$/, '') + '/comments';
}

export async function ensureCommentsDir(cardPath: string): Promise<string> {
  const baseDir = getBaseDir();
  const commentsDir = getCommentsDir(cardPath);
  const fullPath = resolve(baseDir, commentsDir);
  await fs.mkdir(fullPath, { recursive: true });
  return commentsDir;
}

export async function writeCommentFile(
  cardPath: string,
  commentId: number | string,
  content: string
): Promise<void> {
  const commentsDir = await ensureCommentsDir(cardPath);
  const commentPath = join(commentsDir, `${commentId}.md`);
  const fullPath = validatePath(commentPath);
  await fs.writeFile(fullPath, content, 'utf-8');
}

export async function readCommentFile(commentPath: string): Promise<string> {
  const fullPath = validatePath(commentPath);
  const content = await fs.readFile(fullPath, 'utf-8');
  return content;
}

export async function writeCardFile(cardPath: string, content: string): Promise<void> {
  const fullPath = validatePath(cardPath);
  await fs.mkdir(join(fullPath, '..'), { recursive: true });
  await fs.writeFile(fullPath, content, 'utf-8');
}
export function mountCardPath(project: Project, cardSlug: string) {
  return join(project.path, 'cards', `${cardSlug}.md`);
}
export function mountProjectPath(slug: string): string {
  return join('projects', slug);
}
export function mountCommentPath(card: Card, comment: Comment) {
  return join(getCommentsDir(card.path), `${comment.id}.md`);
}

export function getCardAssetsDir(cardPath: string): string {
  return cardPath.replace(/\.md$/, '');
}

export function getAssetPath(projectSlug: string, cardSlug: string, filename: string): string {
  return join('projects', projectSlug, 'cards', cardSlug, filename);
}

export async function removeFile(filePath: string): Promise<void> {
  const fullPath = validatePath(filePath);
  await fs.rm(fullPath, { force: true });
}

export async function removeDirectory(dirPath: string): Promise<void> {
  const fullPath = validatePath(dirPath);
  await fs.rm(fullPath, { recursive: true, force: true });
}

export async function removeCardFiles(cardPath: string): Promise<void> {
  await removeFile(cardPath);
  await removeDirectory(getCardAssetsDir(cardPath));
}

export async function moveCardFiles(oldPath: string, newPath: string): Promise<void> {
  if (!oldPath || !newPath || oldPath === newPath) return;

  const oldFullPath = validatePath(oldPath);
  const newFullPath = validatePath(newPath);

  // Renomeia o próprio arquivo .md do card
  await fs.mkdir(join(newFullPath, '..'), { recursive: true });
  await fs.rename(oldFullPath, newFullPath);

  // Move o diretório de anexos do card (sem a extensão .md) para o novo local
  const oldCardDir = resolve(getBaseDir(), getAttachmentDir(oldPath));
  const newCardDir = resolve(getBaseDir(), getAttachmentDir(newPath));
  try {
    await fs.access(oldCardDir);
    await fs.mkdir(newCardDir, { recursive: true });
    await fs.rename(oldCardDir, newCardDir);
  } catch {
    // Diretório de anexos pode não existir (ex: card sem anexos)
  }
}

export async function removeProjectFiles(projectPath: string): Promise<void> {
  await removeDirectory(projectPath);
}

export function getAttachmentDir(cardPath: string): string {
  return cardPath.replace(/\.md$/, '');
}

export async function writeAttachmentFile(
  cardPath: string,
  filename: string,
  buffer: Buffer
): Promise<string> {
  const attachmentDir = getAttachmentDir(cardPath);
  const fullDir = resolve(getBaseDir(), attachmentDir);
  await fs.mkdir(fullDir, { recursive: true });

  const filePath = join(attachmentDir, filename);
  const fullPath = validatePath(filePath);
  await fs.writeFile(fullPath, buffer);
  return filePath;
}

export async function readAttachmentFile(cardPath: string, filename: string): Promise<Blob> {
  const attachmentDir = getAttachmentDir(cardPath);
  const filePath = join(attachmentDir, filename);
  const fullPath = validatePath(filePath);
  const buffer = await fs.readFile(fullPath);
  return new Blob([buffer]);
}

export function getAttachmentPath(cardPath: string, filename: string): string {
  const attachmentDir = getAttachmentDir(cardPath);
  const filePath = join(attachmentDir, filename);
  return validatePath(filePath);
}

export async function attachmentFileExists(cardPath: string, filename: string): Promise<boolean> {
  try {
    await fs.access(getAttachmentPath(cardPath, filename));
    return true;
  } catch {
    return false;
  }
}

export async function removeAttachmentFile(cardPath: string, filename: string): Promise<void> {
  const filePath = join(getAttachmentDir(cardPath), filename);
  await removeFile(filePath);
}
