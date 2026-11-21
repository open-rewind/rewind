// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import * as z from 'zod/mini';
import type {
  ExtensionManifest,
  ExtensionPageDeclaration,
  ExtensionView,
} from '../../../packages/plugin-sdk';

const id = z.string().check(z.regex(/^[a-z][a-z0-9-]{0,63}$/));
const title = z.string().check(z.minLength(1), z.maxLength(64));
const viewSchema = z.strictObject({
  text: z.string().check(z.maxLength(8192)),
  actions: z.optional(z.array(z.strictObject({id, title})).check(z.maxLength(16))),
  sections: z.optional(
    z
      .array(
        z.strictObject({
          id,
          title,
          links: z.array(z.strictObject({id, title, pageId: id})).check(z.maxLength(128)),
        }),
      )
      .check(z.maxLength(16)),
  ),
});

export function parseExtensionView(
  value: unknown,
  manifest: ExtensionManifest,
  page: ExtensionPageDeclaration,
): ExtensionView {
  const view = viewSchema.parse(value);
  const actionIds = view.actions?.map(({id}) => id) ?? [];
  if (
    new Set(actionIds).size !== actionIds.length ||
    actionIds.some((id) => !page.actions?.includes(id))
  ) {
    throw new Error('页面返回了重复或未声明的动作');
  }
  const pageIds = new Set(manifest.pages.map(({id}) => id));
  const sections = view.sections ?? [];
  if (new Set(sections.map(({id}) => id)).size !== sections.length) throw new Error('分区标识重复');
  for (const {links} of sections) {
    if (new Set(links.map(({id}) => id)).size !== links.length) throw new Error('列表入口标识重复');
    if (links.some(({pageId}) => !pageIds.has(pageId) || pageId === page.id)) {
      throw new Error('列表入口必须指向此扩展的另一个页面');
    }
  }
  return view;
}
