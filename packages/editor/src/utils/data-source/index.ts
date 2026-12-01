import type { DataSchema, DataSourceFieldType, DataSourceSchema } from '@tmagic/core';
import { type CascaderOption, type FormConfig, type TabConfig } from '@tmagic/form';
import {
  dataSourceTemplateRegExp,
  getDefaultValueFromFields,
  getKeysArray,
  isArrayIndex,
  isNumber,
  isObject,
} from '@tmagic/utils';

import BaseFormConfig from './formConfigs/base';
import HttpFormConfig from './formConfigs/http';

const dataSourceFormConfig: TabConfig = {
  type: 'tab',
  items: [
    {
      title: '数据定义',
      status: 'fields',
      items: [
        {
          name: 'fields',
          type: 'data-source-fields',
          defaultValue: () => [],
        },
      ],
    },
    {
      title: '方法定义',
      status: 'methods',
      items: [
        {
          name: 'methods',
          type: 'data-source-methods',
          defaultValue: () => [],
        },
      ],
    },
    {
      title: '事件配置',
      items: [
        {
          name: 'events',
          src: 'datasource',
          type: 'event-select',
          defaultValue: [],
        },
      ],
    },
    {
      title: 'mock数据',
      items: [
        {
          name: 'mocks',
          type: 'data-source-mocks',
          defaultValue: () => [],
        },
      ],
    },
    {
      title: '请求参数裁剪',
      display: (_formState, { model }) => model.type === 'http',
      items: [
        {
          name: 'beforeRequest',
          type: 'vs-code',
          parse: true,
          autosize: { minRows: 10, maxRows: 30 },
        },
      ],
    },
    {
      title: '响应数据裁剪',
      display: (_formStat, { model }) => model.type === 'http',
      items: [
        {
          name: 'afterResponse',
          type: 'vs-code',
          parse: true,
          autosize: { minRows: 10, maxRows: 30 },
        },
      ],
    },
  ],
};

const fillConfig = <T = never>(config: FormConfig<T>): FormConfig<T> => [
  ...BaseFormConfig(),
  ...config,
  dataSourceFormConfig,
];

export const getFormConfig = (type: string, configs: Record<string, FormConfig>): FormConfig => {
  switch (type) {
    case 'base':
      return fillConfig([]);
    case 'http':
      return fillConfig(HttpFormConfig);
    default:
      return fillConfig(configs[type] || []);
  }
};

export const getFormValue = (type: string, values: Partial<DataSourceSchema>): Partial<DataSourceSchema> => {
  if (type !== 'http') {
    return values;
  }

  return {
    beforeRequest: `(options, context) => {
  /**
   * 用户可以直接编写函数，在原始接口调用之前，会运行该函数，将这个函数的返回值作为该数据源接口的入参
   *
   * options: HttpOptions
   *
   * interface HttpOptions {
   *  // 请求链接
   *  url: string;
   *  // query参数
   *  params?: Record<string, string>;
   *  // body数据
   *  data?: Record<string, any>;
   *  // 请求头
   *  headers?: Record<string, string>;
   *  // 请求方法 GET/POST
   *  method?: Method;
   * }
   *
   * context：上下文对象
   *
   * interface Content {
   *  app: TMagicApp;
   *  dataSource: HttpDataSource;
   * }
   *
   * return: HttpOptions
   */

  // 此处的返回值会作为这个接口的入参
  return options;
}`,
    afterResponse: `(response, context) => {
  /**
   * 用户可以直接编写函数，在原始接口返回之后，会运行该函数，将这个函数的返回值作为该数据源接口的返回

    * context：上下文对象
    *
    * interface Content {
    *  app: TMagicApp;
    *  dataSource: HttpDataSource;
    * }
    *
    */

  // 此处的返回值会作为这个接口的返回值
  return response;
}`,
    ...values,
  };
};

export const getDisplayField = (dataSources: DataSourceSchema[], key: string) => {
  const displayState: { value: string; type: 'var' | 'text' }[] = [];

  // 匹配es6字符串模块
  const matches = key.matchAll(dataSourceTemplateRegExp);
  let index = 0;
  for (const match of matches) {
    if (typeof match.index === 'undefined') break;

    // 字符串常量
    displayState.push({
      type: 'text',
      value: key.substring(index, match.index),
    });

    let dsText = '';
    let ds: DataSourceSchema | undefined;
    let fields: DataSchema[] | undefined;
    // 将模块解析成数据源对应的值
    getKeysArray(match[1]).forEach((item, index) => {
      if (index === 0) {
        ds = dataSources.find((ds) => ds.id === item);
        dsText += ds?.title || item;
        fields = ds?.fields;
        return;
      }

      if (isNumber(item)) {
        dsText += `[${item}]`;
      } else {
        const field = fields?.find((field) => field.name === item);
        fields = field?.fields;
        dsText += `.${field?.title || item}`;
      }
    });

    displayState.push({
      type: 'var',
      value: dsText,
    });

    index = match.index + match[0].length;
  }

  if (index < key.length) {
    displayState.push({
      type: 'text',
      value: key.substring(index),
    });
  }

  return displayState;
};

interface FieldCascaderOption extends CascaderOption {
  children?: FieldCascaderOption[];
  /** 字段类型。数组节点才需要继续补下标 */
  fieldType?: DataSourceFieldType;
  /** 数组下标节点，不是 schema 里的字段 */
  arrayIndex?: boolean;
}

/** 编辑器里这份数据源当前用于展示的数据：优先 useInEditor 的 mock，否则用字段默认值 */
export const getDataSourceEditorData = (ds: Pick<DataSourceSchema, 'fields' | 'mocks'>): Record<string, any> => {
  const mock = ds.mocks?.find((item) => item.useInEditor)?.data;
  if (mock && isObject(mock)) return mock;
  return getDefaultValueFromFields(ds.fields || []);
};

const cloneSchemaOptions = (nodes: FieldCascaderOption[]): FieldCascaderOption[] =>
  nodes
    .filter((node) => !node.arrayIndex)
    .map((node) => ({
      label: node.label,
      value: node.value,
      fieldType: node.fieldType,
      ...(node.children?.length ? { children: cloneSchemaOptions(node.children) } : {}),
    }));

const cloneOptions = (nodes: FieldCascaderOption[]): FieldCascaderOption[] =>
  nodes.map((node) => ({
    label: node.label,
    value: node.value,
    fieldType: node.fieldType,
    ...(node.arrayIndex ? { arrayIndex: true } : {}),
    ...(node.children?.length ? { children: cloneOptions(node.children) } : {}),
  }));

/**
 * 已选路径对不上选项时补节点，否则级联框输入框是空的。
 * 数组字段后面缺的下标会补上；只展示下标时，已保存的元素字段路径（`array.xxx`）也会补回。
 * 对象上的数字字段名仍然按字段处理。
 */
export const ensureSelectedArrayIndices = (options: FieldCascaderOption[], fieldPath: Array<string | number>) => {
  let level = options;
  let parent: FieldCascaderOption | undefined;

  for (let i = 0; i < fieldPath.length; i++) {
    const segment = `${fieldPath[i]}`;
    let node = level.find((opt) => `${opt.value}` === segment);

    if (!node && parent?.fieldType === 'array') {
      if (isArrayIndex(segment)) {
        const fromSchema = cloneSchemaOptions(level);
        const fromIndex = cloneSchemaOptions(level.find((item) => item.arrayIndex)?.children || []);
        const children = fromSchema.length ? fromSchema : fromIndex;
        node = {
          label: `[${segment}]`,
          value: Number(segment),
          arrayIndex: true,
          ...(children.length ? { children } : {}),
        };
        level.push(node);
      } else {
        node = cloneOptions(level.find((item) => item.arrayIndex)?.children || []).find(
          (item) => !item.arrayIndex && `${item.value}` === segment,
        );
        if (node) level.push(node);
      }
    }

    if (!node) return;

    parent = node;
    if (i === fieldPath.length - 1) return;
    if (!node.children) node.children = [];
    level = node.children;
  }
};

export interface CascaderFieldsContext {
  /**
   * 是否把数组元素字段直接列在数组下面（`array.xxx`）。
   * 迭代器子组件里为 true，同时保留下标（`array[0].xxx` / `array.0.xxx`）。
   * 为 false 时只保留下标。不传则保留元素字段，供事件选择等其它调用方使用。
   */
  directArrayElements?: boolean;
}

/** 数组下标固定提供 0–19，不随 mock 或默认值的长度变化 */
const ARRAY_INDEX_COUNT = 20;

const appendArrayIndexOptions = (
  field: DataSchema,
  dataSourceFieldType: DataSourceFieldType[],
  typeSet: Set<DataSourceFieldType>,
  includesAny: boolean,
  context: CascaderFieldsContext,
): FieldCascaderOption[] => {
  const elementFields = field.fields;
  const taken = new Set((elementFields || []).map((item) => item.name));
  const elementType: DataSourceFieldType = elementFields?.length ? 'object' : 'any';
  // 没声明元素结构时，限定了具体类型就选不中这个下标
  if (!elementFields?.length && !includesAny) return [];

  const children = getCascaderOptionsFromFields(elementFields, dataSourceFieldType, {}, context);

  const indexMatches = includesAny || typeSet.has(elementType);
  if (!indexMatches && !children.length) return [];

  const indexNodes: FieldCascaderOption[] = [];
  for (let index = 0; index < ARRAY_INDEX_COUNT; index++) {
    const name = `${index}`;
    // 元素上已有同名数字字段时，下标不占用这个 value，和 resolveFieldByPath 的优先顺序一致
    if (taken.has(name)) continue;

    indexNodes.push({
      label: `[${index}]`,
      value: index,
      arrayIndex: true,
      ...(children.length ? { children } : {}),
    });
  }

  return indexNodes;
};

export const getCascaderOptionsFromFields = (
  fields: DataSchema[] = [],
  dataSourceFieldType: DataSourceFieldType[] = ['any'],
  data?: Record<string, any>,
  context: CascaderFieldsContext = {},
): FieldCascaderOption[] => {
  const typeSet = new Set<DataSourceFieldType>(dataSourceFieldType.length ? dataSourceFieldType : ['any']);
  const includesAny = typeSet.has('any');

  const result: FieldCascaderOption[] = [];

  for (const field of fields) {
    const fieldType = field.type || 'any';
    const isContainerType = fieldType === 'any' || fieldType === 'array' || fieldType === 'object';
    const showElementFields = fieldType !== 'array' || context.directArrayElements !== false;
    // 下标固定 0–19，不看 mock 有没有写出这一层。调用方传了 data，子树就继续带上，
    // 否则数组元素上的嵌套数组，以及 mock 里缺了的中间对象，都不会出现下标。
    const nestedData = data ? {} : undefined;

    let children: FieldCascaderOption[] =
      isContainerType && showElementFields
        ? getCascaderOptionsFromFields(field.fields, dataSourceFieldType, nestedData, context)
        : [];

    if (fieldType === 'array' && data) {
      const indexNodes = appendArrayIndexOptions(field, dataSourceFieldType, typeSet, includesAny, context);
      children = [...children, ...indexNodes];
    }

    const matchesType = includesAny || typeSet.has(fieldType);

    if (matchesType || (isContainerType && children.length)) {
      result.push({
        label: `${field.title || field.name}(${field.type})`,
        value: field.name,
        children,
        fieldType,
      });
    }
  }

  return result;
};

/**
 * 按字段名路径下钻 DataSchema。
 * @param skipNumberIndices 为 true 时跳过数字段（模板路径中的数组下标，如 arr[0].x）
 * @param allowArrayIndex 为 true 时识别数组下标。`number` 只能是下标；数字字符串先按当前层字段名匹配，没有同名字段时才当中下标
 */
export const resolveFieldByPath = (
  fields: DataSchema[] | undefined,
  fieldNames: Array<string | number>,
  options: { skipNumberIndices?: boolean; allowArrayIndex?: boolean } = {},
): {
  ok: boolean;
  field?: DataSchema;
  fields: DataSchema[];
  failedName?: string;
  /** number 下标没有紧跟在数组字段后面 */
  invalidArrayIndex?: boolean;
  /** 路径停在数组下标上，当前值是数组元素 */
  arrayElement?: boolean;
  /** 数组没有子字段，元素类型未知 */
  untypedArrayElement?: boolean;
} => {
  let currentFields = fields || [];
  let field: DataSchema | undefined;
  /** 刚消费了数组下标，路径若在此结束则当前值是数组元素 */
  let atArrayElement = false;
  let arrayIndexName = '';

  for (const name of fieldNames) {
    if (options.skipNumberIndices && isNumber(name)) {
      continue;
    }

    const segment = `${name}`;
    // number 不能当字段名。数字字符串仅在当前层没有同名字段时才当中下标，避免盖住名为 "0" 的子字段。
    if (options.allowArrayIndex && isArrayIndex(name) && field?.type === 'array' && !atArrayElement) {
      const namedField = typeof name === 'string' ? currentFields.find((item) => item.name === segment) : undefined;
      if (!namedField) {
        atArrayElement = true;
        arrayIndexName = segment;
        continue;
      }
    }

    if (options.allowArrayIndex && typeof name === 'number') {
      return { ok: false, fields: currentFields, failedName: segment, invalidArrayIndex: true };
    }

    atArrayElement = false;

    if (!currentFields.length) {
      return { ok: false, fields: currentFields, failedName: segment };
    }
    field = currentFields.find((item) => item.name === segment);
    if (!field) {
      return { ok: false, fields: currentFields, failedName: segment };
    }
    currentFields = field.fields || [];
  }

  if (atArrayElement && field?.type === 'array') {
    const elementFields = field.fields || [];
    const untypedArrayElement = elementFields.length === 0;
    return {
      ok: true,
      arrayElement: true,
      untypedArrayElement,
      field: {
        name: arrayIndexName,
        // 有子字段时元素是这些字段组成的对象；没有子字段时类型未知，不能当成显式 any
        type: untypedArrayElement ? 'any' : 'object',
        fields: elementFields,
      },
      fields: elementFields,
    };
  }

  return { field, ok: true, fields: currentFields };
};

export const getFieldType = (ds: DataSourceSchema | undefined, fieldNames: Array<string | number>) => {
  const { ok, field, untypedArrayElement } = resolveFieldByPath(ds?.fields, fieldNames, {
    allowArrayIndex: true,
  });
  if (!ok || untypedArrayElement) return '';
  return field?.type || '';
};
