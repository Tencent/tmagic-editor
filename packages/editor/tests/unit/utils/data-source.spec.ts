/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { describe, expect, test } from 'vitest';

import {
  ensureSelectedArrayIndices,
  getCascaderOptionsFromFields,
  getDataSourceEditorData,
  getDisplayField,
  getFieldType,
  getFormConfig,
  getFormValue,
  resolveFieldByPath,
} from '@editor/utils/data-source';

const arrayIndexValues = (count = 20) => Array.from({ length: count }, (_, index) => index);

describe('data-source utils', () => {
  test('getFormConfig - base 类型', () => {
    const cfg = getFormConfig('base', {});
    expect(Array.isArray(cfg)).toBe(true);
  });

  test('getFormConfig - http 类型', () => {
    const cfg = getFormConfig('http', {});
    expect(Array.isArray(cfg)).toBe(true);
  });

  test('getFormConfig - 未知类型走自定义 configs', () => {
    const cfg = getFormConfig('custom', { custom: [{ name: 'foo' }] as any });
    expect(Array.isArray(cfg)).toBe(true);
  });

  test('getFormValue - 非 http 直接返回', () => {
    const result = getFormValue('base', { id: '1' } as any);
    expect(result).toEqual({ id: '1' });
  });

  test('getFormValue - http 类型时附带 beforeRequest/afterResponse 模板', () => {
    const result = getFormValue('http', { id: '1' } as any) as any;
    expect(result.beforeRequest).toContain('return options');
    expect(result.afterResponse).toContain('return response');
  });

  test('getDisplayField 解析模板', () => {
    const dsList = [
      {
        id: 'ds_1',
        title: '数据源1',
        fields: [{ name: 'name', title: '名称' }],
      },
    ] as any;
    const segs = getDisplayField(dsList, 'hello ${ds_1.name} world');
    expect(segs[0]).toEqual({ type: 'text', value: 'hello ' });
    expect(segs[1]).toEqual({ type: 'var', value: '数据源1.名称' });
    expect(segs[2]).toEqual({ type: 'text', value: ' world' });
  });

  test('getDisplayField 数字索引', () => {
    const segs = getDisplayField([{ id: 'ds', title: 'D', fields: [{ name: 'arr' }] }] as any, '${ds.arr[0]}');
    const varSeg = segs.find((s) => s.type === 'var');
    expect(varSeg?.value).toBe('D.arr[0]');
  });

  test('getDisplayField 无模板时返回单段 text', () => {
    const segs = getDisplayField([], 'plain');
    expect(segs).toEqual([{ type: 'text', value: 'plain' }]);
  });

  test('getCascaderOptionsFromFields 默认包含所有类型', () => {
    const fields: any = [
      { name: 'a', type: 'string' },
      { name: 'b', type: 'object', fields: [{ name: 'b1', type: 'string' }] },
    ];
    const opts = getCascaderOptionsFromFields(fields);
    expect(opts).toHaveLength(2);
    expect(opts[1].children).toHaveLength(1);
  });

  test('getCascaderOptionsFromFields 过滤指定 fieldType', () => {
    const fields: any = [
      { name: 'a', type: 'number' },
      { name: 'b', type: 'string' },
    ];
    const opts = getCascaderOptionsFromFields(fields, ['number']);
    expect(opts.map((o) => o.value)).toEqual(['a']);
  });

  test('resolveFieldByPath 沿 path 下钻', () => {
    const fields: any = [
      {
        name: 'obj',
        type: 'object',
        fields: [{ name: 'name', type: 'string' }],
      },
      {
        name: 'arr',
        type: 'array',
        fields: [{ name: 'item', type: 'number' }],
      },
    ];

    expect(resolveFieldByPath(fields, ['obj', 'name'])).toMatchObject({
      ok: true,
      field: { name: 'name', type: 'string' },
      fields: [],
    });
    expect(resolveFieldByPath(fields, ['obj']).field?.name).toBe('obj');
    expect(resolveFieldByPath(fields, ['unknown'])).toEqual({
      ok: false,
      fields,
      failedName: 'unknown',
    });
    expect(resolveFieldByPath(undefined, ['x'])).toEqual({
      ok: false,
      fields: [],
      failedName: 'x',
    });
    expect(resolveFieldByPath(fields, []).ok).toBe(true);
  });

  test('resolveFieldByPath 可跳过数字下标', () => {
    const fields: any = [
      {
        name: 'arr',
        type: 'array',
        fields: [{ name: 'item', type: 'number', fields: [{ name: 'n', type: 'string' }] }],
      },
    ];

    const result = resolveFieldByPath(fields, ['arr', '0', 'item'], { skipNumberIndices: true });
    expect(result.ok).toBe(true);
    expect(result.field?.name).toBe('item');
    expect(result.fields).toEqual([{ name: 'n', type: 'string' }]);

    const failed = resolveFieldByPath(fields, ['arr', '0', 'missing'], { skipNumberIndices: true });
    expect(failed.ok).toBe(false);
    expect(failed.failedName).toBe('missing');
  });

  test('resolveFieldByPath 数组字段后可接下标，下标可以是 number', () => {
    const fields: any = [
      {
        name: 'arr',
        type: 'array',
        fields: [{ name: 'item', type: 'string' }],
      },
      {
        name: 'title',
        type: 'string',
      },
      {
        name: 'matrix',
        type: 'array',
        fields: [{ name: 'row', type: 'array', fields: [{ name: 'cell', type: 'number' }] }],
      },
    ];

    const byNumber = resolveFieldByPath(fields, ['arr', 0, 'item'], { allowArrayIndex: true });
    expect(byNumber.ok).toBe(true);
    expect(byNumber.field).toMatchObject({ name: 'item', type: 'string' });

    const byNumericString = resolveFieldByPath(fields, ['arr', '0', 'item'], {
      allowArrayIndex: true,
    });
    expect(byNumericString.ok).toBe(true);
    expect(byNumericString.field?.name).toBe('item');

    const element = resolveFieldByPath(fields, ['arr', 0], { allowArrayIndex: true });
    expect(element.ok).toBe(true);
    expect(element.field).toMatchObject({ name: '0', type: 'object' });

    const nested = resolveFieldByPath(fields, ['matrix', 0, 'row', 1, 'cell'], {
      allowArrayIndex: true,
    });
    expect(nested.ok).toBe(true);
    expect(nested.field).toMatchObject({ name: 'cell', type: 'number' });

    const invalid = resolveFieldByPath(fields, ['title', 0], { allowArrayIndex: true });
    expect(invalid).toMatchObject({ ok: false, invalidArrayIndex: true, failedName: '0' });

    const untyped = resolveFieldByPath([{ name: 'ids', type: 'array' }] as any, ['ids', 0], {
      allowArrayIndex: true,
    });
    expect(untyped.ok).toBe(true);
    expect(untyped.untypedArrayElement).toBe(true);
    expect(untyped.field).toMatchObject({ name: '0', type: 'any' });

    // 数字字符串优先匹配同名字段；number 仍是下标，再继续找元素上的字段
    const numericName = resolveFieldByPath(
      [
        {
          name: 'arr',
          type: 'array',
          fields: [{ name: '0', type: 'object', fields: [{ name: 'x', type: 'string' }] }],
        },
      ] as any,
      ['arr', '0', 'x'],
      { allowArrayIndex: true },
    );
    expect(numericName.ok).toBe(true);
    expect(numericName.field).toMatchObject({ name: 'x', type: 'string' });

    const indexThenProp = resolveFieldByPath(
      [
        {
          name: 'arr',
          type: 'array',
          fields: [
            { name: '0', type: 'number' },
            { name: 'item', type: 'string' },
          ],
        },
      ] as any,
      ['arr', 0, 'item'],
      { allowArrayIndex: true },
    );
    expect(indexThenProp.ok).toBe(true);
    expect(indexThenProp.field).toMatchObject({ name: 'item', type: 'string' });

    const namedZero = resolveFieldByPath(
      [
        {
          name: 'arr',
          type: 'array',
          fields: [
            { name: '0', type: 'number' },
            { name: 'item', type: 'string' },
          ],
        },
      ] as any,
      ['arr', '0'],
      { allowArrayIndex: true },
    );
    expect(namedZero.arrayElement).toBeUndefined();
    expect(namedZero.field).toMatchObject({ name: '0', type: 'number' });
  });

  test('getFieldType 沿 path 取最终类型', () => {
    const ds: any = {
      fields: [
        { name: 'obj', type: 'object', fields: [{ name: 'name', type: 'string' }] },
        { name: 'arr', type: 'array', fields: [{ name: 'item', type: 'string' }] },
        { name: 'ids', type: 'array' },
        { name: 'keyed', type: 'array', fields: [{ name: '0', type: 'number' }] },
      ],
    };
    expect(getFieldType(ds, ['obj', 'name'])).toBe('string');
    expect(getFieldType(ds, ['obj'])).toBe('object');
    expect(getFieldType(ds, ['unknown'])).toBe('');
    expect(getFieldType(undefined, ['x'])).toBe('');
    expect(getFieldType(ds, ['arr', 0, 'item'])).toBe('string');
    expect(getFieldType(ds, ['arr', '0', 'item'])).toBe('string');
    expect(getFieldType(ds, ['arr', 0])).toBe('object');
    expect(getFieldType(ds, ['ids', 0])).toBe('');
    expect(getFieldType(ds, ['keyed', '0'])).toBe('number');
    expect(getFieldType(ds, ['keyed', 0, '0'])).toBe('number');
  });

  test('getFormConfig - 内部 tab 配置 defaultValue/display 函数行为', () => {
    const cfg = getFormConfig('http', {}) as any[];
    // 从尾部找到 tab 节点 (TabConfig)
    const tab = cfg[cfg.length - 1];
    const items = tab.items as any[];

    // 数据定义 / 方法定义 / mock 数据 等 tab 的 defaultValue 应返回 []
    items.forEach((tabItem) => {
      tabItem.items.forEach((field: any) => {
        if (typeof field.defaultValue === 'function') {
          expect(field.defaultValue()).toEqual([]);
        }
      });
    });

    // 请求参数裁剪 / 响应数据裁剪 仅当 model.type === 'http' 时显示
    const trimTabs = items.filter((t: any) => typeof t.display === 'function');
    expect(trimTabs.length).toBeGreaterThan(0);
    trimTabs.forEach((t: any) => {
      expect(t.display({}, { model: { type: 'http' } })).toBe(true);
      expect(t.display({}, { model: { type: 'base' } })).toBe(false);
    });
  });

  test('getDisplayField match.index 为 undefined 时跳出', () => {
    const segs = getDisplayField([], '');
    expect(segs).toEqual([]);
  });

  test('getDisplayField 数据源/字段未命中走 fallback', () => {
    const segs = getDisplayField([], '${unknown.foo}');
    const varSeg = segs.find((s) => s.type === 'var');
    expect(varSeg?.value).toBe('unknown.foo');
  });

  test('getCascaderOptionsFromFields - 子字段命中时父级也保留', () => {
    const fields: any = [
      {
        name: 'obj',
        type: 'object',
        fields: [{ name: 'inner', type: 'number' }],
      },
    ];
    const opts = getCascaderOptionsFromFields(fields, ['number']);
    expect(opts).toHaveLength(1);
    expect(opts[0].children).toHaveLength(1);
  });

  test('getCascaderOptionsFromFields - 空数组及 undefined 字段类型默认 any', () => {
    const fields: any = [{ name: 'a' }];
    const opts = getCascaderOptionsFromFields(fields, []);
    expect(opts).toHaveLength(1);
  });

  test('getDataSourceEditorData 优先 useInEditor mock，否则用字段默认值', () => {
    const fields: any = [{ name: 'array', type: 'array', defaultValue: [{ a: 1 }] }];
    expect(getDataSourceEditorData({ fields, mocks: [] })).toEqual({ array: [{ a: 1 }] });
    expect(
      getDataSourceEditorData({
        fields,
        mocks: [{ title: 'off', enable: true, useInEditor: false, data: { array: [] } }],
      }),
    ).toEqual({ array: [{ a: 1 }] });
    expect(
      getDataSourceEditorData({
        fields,
        mocks: [{ title: 'on', enable: true, useInEditor: true, data: { array: [{ a: 2 }, { a: 3 }] } }],
      }),
    ).toEqual({ array: [{ a: 2 }, { a: 3 }] });
    expect(
      getDataSourceEditorData({
        fields,
        mocks: [{ title: 'bad', enable: true, useInEditor: true, data: [] as any }],
      }),
    ).toEqual({ array: [{ a: 1 }] });
  });

  test('getCascaderOptionsFromFields 按数组数据展示 array[i].field', () => {
    const fields: any = [
      {
        name: 'array',
        title: 'array',
        type: 'array',
        fields: [{ name: 'xxx', title: 'xxx', type: 'string' }],
      },
      {
        name: 'obj',
        type: 'object',
        fields: [
          {
            name: 'list',
            type: 'array',
            fields: [{ name: 'xxxx', type: 'number' }],
          },
        ],
      },
    ];
    const opts = getCascaderOptionsFromFields(fields, ['any'], {
      array: [{ xxx: 'a' }, { xxx: 'b' }],
      obj: { list: [{ xxxx: 1 }] },
    });

    const arrayNode = opts.find((item) => item.value === 'array');
    expect(arrayNode?.children?.map((item) => item.value)).toEqual(['xxx', ...arrayIndexValues()]);
    expect(arrayNode?.children?.[1]).toMatchObject({ label: '[0]', value: 0, arrayIndex: true });
    expect(arrayNode?.children?.[1].children?.[0].value).toBe('xxx');

    const listNode = opts.find((item) => item.value === 'obj')?.children?.find((item) => item.value === 'list');
    expect(listNode?.children?.map((item) => item.value)).toEqual(['xxxx', ...arrayIndexValues()]);
  });

  test('非迭代器子组件只保留数组下标，子组件同时保留 array.xxx', () => {
    const fields: any = [
      {
        name: 'array',
        type: 'array',
        fields: [{ name: 'xxx', type: 'string' }],
      },
      {
        name: 'obj',
        type: 'object',
        fields: [
          {
            name: 'list',
            type: 'array',
            fields: [{ name: 'yyyy', type: 'number' }],
          },
        ],
      },
    ];
    const data = {
      array: [{ xxx: 'a' }, { xxx: 'b' }],
      obj: { list: [{ yyyy: 1 }] },
    };

    const outside = getCascaderOptionsFromFields(fields, ['any'], data, { directArrayElements: false });
    const arrayNode = outside.find((item) => item.value === 'array');
    expect(arrayNode?.children?.map((item) => item.value)).toEqual(arrayIndexValues());
    expect(arrayNode?.children?.[0].children?.map((item) => item.value)).toEqual(['xxx']);
    const listNode = outside.find((item) => item.value === 'obj')?.children?.find((item) => item.value === 'list');
    expect(listNode?.children?.map((item) => item.value)).toEqual(arrayIndexValues());

    const inside = getCascaderOptionsFromFields(fields, ['any'], data, { directArrayElements: true });
    expect(inside.find((item) => item.value === 'array')?.children?.map((item) => item.value)).toEqual([
      'xxx',
      ...arrayIndexValues(),
    ]);
    const insideList = inside.find((item) => item.value === 'obj')?.children?.find((item) => item.value === 'list');
    expect(insideList?.children?.map((item) => item.value)).toEqual(['yyyy', ...arrayIndexValues()]);
  });

  test('getCascaderOptionsFromFields 元素字段与下标同名时保留字段', () => {
    const fields: any = [
      {
        name: 'array',
        type: 'array',
        fields: [
          { name: '0', type: 'number' },
          { name: 'xxx', type: 'string' },
        ],
      },
    ];
    const opts = getCascaderOptionsFromFields(fields, ['any'], {
      array: [{ xxx: 'a' }, { xxx: 'b' }],
    });
    expect(opts[0].children?.map((item) => item.value)).toEqual(['0', 'xxx', ...arrayIndexValues().slice(1)]);
    expect(opts[0].children?.find((item) => item.value === '0')?.arrayIndex).toBeUndefined();
    expect(opts[0].children?.find((item) => item.value === 1)?.arrayIndex).toBe(true);
  });

  test('getCascaderOptionsFromFields 限定字段类型时仍保留能下钻到该类型的数组项', () => {
    const fields: any = [
      {
        name: 'array',
        type: 'array',
        fields: [{ name: 'n', type: 'number' }],
      },
    ];
    const opts = getCascaderOptionsFromFields(fields, ['number'], { array: [{ n: 1 }] });
    expect(opts[0].children?.map((item) => item.value)).toEqual(['n', ...arrayIndexValues()]);
    expect(opts[0].children?.[1].children?.map((item) => item.value)).toEqual(['n']);

    const objectOnly = getCascaderOptionsFromFields(
      [{ name: 'array', type: 'array', fields: [{ name: 'n', type: 'number' }] }] as any,
      ['object'],
      { array: [{ n: 1 }] },
    );
    expect(objectOnly[0].children?.map((item) => item.value)).toEqual(arrayIndexValues());
  });

  test('getCascaderOptionsFromFields 未声明元素结构时只在允许 any 时展示下标', () => {
    const fields: any = [{ name: 'array', type: 'array' }];
    const data = { array: [1, 2] };
    const anyOpts = getCascaderOptionsFromFields(fields, ['any'], data);
    expect(anyOpts[0].children?.map((item) => item.label)).toEqual(arrayIndexValues().map((value) => `[${value}]`));
    expect(anyOpts[0].children?.[0].children).toBeUndefined();

    expect(getCascaderOptionsFromFields(fields, ['number'], data)).toEqual([]);
  });

  test('getCascaderOptionsFromFields 不传数据时不插入数组下标', () => {
    const fields: any = [
      {
        name: 'array',
        type: 'array',
        defaultValue: [{ xxx: 1 }],
        fields: [{ name: 'xxx', type: 'string' }],
      },
    ];
    const opts = getCascaderOptionsFromFields(fields);
    expect(opts[0].children?.map((item) => item.value)).toEqual(['xxx']);
  });

  test('ensureSelectedArrayIndices 为数据里没有的下标补节点，非数组不补', () => {
    const fields: any = [
      {
        name: 'array',
        type: 'array',
        fields: [{ name: 'xxx', type: 'string' }],
      },
      { name: 'title', type: 'string' },
    ];
    const opts = getCascaderOptionsFromFields(fields, ['any'], { array: [] });
    ensureSelectedArrayIndices(opts, ['array', '1', 'xxx']);
    const arrayNode = opts.find((item) => item.value === 'array');
    expect(arrayNode?.children?.map((item) => item.value)).toEqual(['xxx', ...arrayIndexValues()]);
    expect(arrayNode?.children?.[1].children?.[0].value).toBe('xxx');

    const titleOpts = getCascaderOptionsFromFields(fields, ['any'], { array: [] });
    ensureSelectedArrayIndices(titleOpts, ['title', '0']);
    expect(titleOpts.find((item) => item.value === 'title')?.children).toEqual([]);
  });

  test('ensureSelectedArrayIndices 只剩已有下标时，缺失下标复制元素字段', () => {
    const fields: any = [
      {
        name: 'array',
        type: 'array',
        fields: [{ name: 'xxx', type: 'string' }],
      },
    ];
    const opts = getCascaderOptionsFromFields(
      fields,
      ['any'],
      { array: [{ xxx: 'a' }] },
      { directArrayElements: false },
    );
    ensureSelectedArrayIndices(opts, ['array', '3', 'xxx']);
    const index = opts[0].children?.find((item) => item.value === 3);
    expect(index?.children?.map((item) => item.value)).toEqual(['xxx']);
  });

  test('ensureSelectedArrayIndices 下标之后还有不存在的字段时停住', () => {
    const fields: any = [{ name: 'array', type: 'array' }];
    const opts = getCascaderOptionsFromFields(fields, ['any'], { array: [] });
    ensureSelectedArrayIndices(opts, ['array', '2', 'missing']);
    expect(opts[0].children?.map((item) => item.value)).toEqual(arrayIndexValues());
    expect(opts[0].children?.find((item) => item.value === 2)?.children).toEqual([]);
  });

  test('没有 mock 和默认值时仍可按字段结构选择 array[0].xxx', () => {
    const fields: any = [
      {
        name: 'array',
        type: 'array',
        fields: [
          { name: 'xxx', type: 'string' },
          { name: 'list', type: 'array', fields: [{ name: 'yyyy', type: 'number' }] },
        ],
      },
    ];

    const outside = getCascaderOptionsFromFields(fields, ['any'], {}, { directArrayElements: false });
    expect(outside[0].children?.map((item) => item.value)).toEqual(arrayIndexValues());
    expect(outside[0].children?.[0].children?.map((item) => item.value)).toEqual(['xxx', 'list']);
    const nested = outside[0].children?.[0].children?.find((item) => item.value === 'list');
    expect(nested?.children?.map((item) => item.value)).toEqual(arrayIndexValues());
    expect(nested?.children?.[0].children?.map((item) => item.value)).toEqual(['yyyy']);

    const inside = getCascaderOptionsFromFields(fields, ['any'], { array: [] }, { directArrayElements: true });
    expect(inside[0].children?.map((item) => item.value)).toEqual(['xxx', 'list', ...arrayIndexValues()]);
    const directList = inside[0].children?.find((item) => item.value === 'list');
    expect(directList?.children?.map((item) => item.value)).toEqual(['yyyy', ...arrayIndexValues()]);
  });

  test('mock 缺了中间对象时，下层数组仍有下标', () => {
    const fields: any = [
      {
        name: 'obj',
        type: 'object',
        fields: [{ name: 'list', type: 'array', fields: [{ name: 'yyyy', type: 'number' }] }],
      },
    ];
    const opts = getCascaderOptionsFromFields(fields, ['any'], { unrelated: true }, { directArrayElements: false });
    const list = opts[0].children?.find((item) => item.value === 'list');
    expect(list?.children?.map((item) => item.value)).toEqual(arrayIndexValues());
    expect(list?.children?.[0].children?.map((item) => item.value)).toEqual(['yyyy']);
  });

  test('ensureSelectedArrayIndices 只留下标时补回已选的元素字段', () => {
    const fields: any = [
      {
        name: 'array',
        type: 'array',
        fields: [
          { name: 'xxx', type: 'string' },
          { name: 'list', type: 'array', fields: [{ name: 'yyyy', type: 'number' }] },
        ],
      },
    ];
    const opts = getCascaderOptionsFromFields(fields, ['any'], {}, { directArrayElements: false });
    ensureSelectedArrayIndices(opts, ['array', 'xxx']);
    expect(opts[0].children?.find((item) => item.value === 'xxx')).toMatchObject({
      value: 'xxx',
      fieldType: 'string',
    });

    const nested = getCascaderOptionsFromFields(fields, ['any'], {}, { directArrayElements: false });
    ensureSelectedArrayIndices(nested, ['array', 'list', 2, 'yyyy']);
    const list = nested[0].children?.find((item) => item.value === 'list');
    expect(list?.arrayIndex).toBeUndefined();
    expect(list?.children?.map((item) => item.value)).toEqual(arrayIndexValues());
    expect(list?.children?.find((item) => item.value === 2)?.children?.map((item) => item.value)).toEqual(['yyyy']);

    const bare = getCascaderOptionsFromFields(fields, ['any'], undefined, { directArrayElements: false });
    ensureSelectedArrayIndices(bare, ['array', 'xxx']);
    expect(bare[0].children).toEqual([]);
  });

  test('getFieldType - 第二层 fields 缺失提前返回', () => {
    const ds: any = { fields: [{ name: 'a', type: 'string' }] };
    expect(getFieldType(ds, ['a', 'b'])).toBe('');
  });
});
