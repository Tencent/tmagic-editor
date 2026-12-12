/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
/**
 * 宿主注入 SDK 实例的接管行为：全局键必须在 sdk-instance 求值之前挂上，
 * 之后 editorService 等单例都应指向注入的实例，且不再自建浏览器单例。
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { createDslSdk, injectedSdk } = vi.hoisted(() => {
  const makeSdk = (tag: string) => ({
    tag,
    editor: { tag },
    history: {},
    props: {},
    dataSource: {},
    codeBlock: {},
    dep: {},
    events: {},
    storage: {},
    componentList: {},
  });
  return {
    createDslSdk: vi.fn(() => makeSdk('fallback')),
    injectedSdk: makeSdk('injected'),
  };
});

vi.mock('@editor/sdk', () => ({ createDslSdk }));
vi.mock('@editor/sdk/services/WebStorage', () => ({ Protocol: {}, WebStorage: class {} }));
vi.mock('@editor/utils/config', () => ({ getEditorConfig: () => (code: string) => code }));
vi.mock('@editor/utils/dep/collect-worker-client', () => ({ CollectWorkerClient: class {} }));
vi.mock('@editor/utils/indexed-db', () => ({ idbGet: vi.fn(), idbSet: vi.fn() }));
vi.mock('@editor/utils/props', () => ({ copyTextToClipboard: vi.fn(), notifyByDesign: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  createDslSdk.mockClear();
  delete (globalThis as any).__MAGIC_DSL_OPERATOR_SDK__;
  delete (globalThis as any).__MAGIC_DSL_OPERATOR_SDK_TAKEN__;
});

describe('services/sdk-instance', () => {
  test('注入全局实例时直接复用，并打上 TAKEN 标记', async () => {
    (globalThis as any).__MAGIC_DSL_OPERATOR_SDK__ = injectedSdk;

    const instance = await import('@editor/services/sdk-instance');

    expect(instance.editorService).toBe(injectedSdk.editor);
    expect(instance.propsService).toBe(injectedSdk.props);
    expect(instance.default).toBe(injectedSdk);
    expect((globalThis as any).__MAGIC_DSL_OPERATOR_SDK_TAKEN__).toBe(true);
    expect(createDslSdk).not.toHaveBeenCalled();
  });

  test('未注入时保持默认行为：自建浏览器单例且不带 TAKEN 标记', async () => {
    const instance = await import('@editor/services/sdk-instance');

    expect(createDslSdk).toHaveBeenCalledOnce();
    expect((instance.default as any).tag).toBe('fallback');
    expect((globalThis as any).__MAGIC_DSL_OPERATOR_SDK_TAKEN__).toBeUndefined();
    expect(instance.editorService).not.toBe(injectedSdk.editor);
  });
});
