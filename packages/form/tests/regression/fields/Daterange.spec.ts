/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.  All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { describe, expect, test } from 'vitest';
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import ElementPlus from 'element-plus';

import MagicForm, { MDaterange, MForm } from '@form/index';

/**
 * 缺陷回归：valueFormat 为 'X' 时秒级时间戳初值回填给选择器时被当成格式化日期处理。
 * 修复 commit: f12f78c9 fix(form): 日期/时间字段支持 valueFormat 为 X 的秒级时间戳
 */
const getWrapper = (config: any[], initValues: any) =>
  mount(MForm, {
    global: {
      plugins: [ElementPlus as any, MagicForm as any],
    },
    props: {
      initValues,
      config,
    },
  });

describe('Daterange valueFormat 为 X 的秒级时间戳回填', () => {
  test('普通表单：picker 收到数字秒，模型值不被改写，change 写入秒数字', async () => {
    const wrapper = getWrapper([{ type: 'daterange', text: 'daterange', name: 'range', valueFormat: 'X' }], {
      range: [1626507420, 1626593820],
    });

    await nextTick();

    expect(wrapper.findComponent(MDaterange).exists()).toBe(true);
    const picker = wrapper.findComponent({ name: 'TMDatePicker' });
    expect(picker.exists()).toBe(true);
    expect(picker.props('modelValue')).toEqual([1626507420, 1626593820]);
    expect((wrapper.vm as any).values.range).toEqual([1626507420, 1626593820]);

    picker.vm.$emit('update:modelValue', ['1626507420', '1626593820']);
    await nextTick();

    expect((wrapper.vm as any).values.range).toEqual([1626507420, 1626593820]);
  });

  test('names 形态：picker 收到数字秒，模型值不被改写，change 写入秒数字', async () => {
    const wrapper = getWrapper([{ type: 'daterange', text: 'daterange', names: ['start', 'end'], valueFormat: 'X' }], {
      start: 1626507420,
      end: 1626593820,
    });

    await nextTick();

    expect(wrapper.findComponent(MDaterange).exists()).toBe(true);
    const picker = wrapper.findComponent({ name: 'TMDatePicker' });
    expect(picker.exists()).toBe(true);
    expect(picker.props('modelValue')).toEqual([1626507420, 1626593820]);
    expect((wrapper.vm as any).values.start).toBe(1626507420);
    expect((wrapper.vm as any).values.end).toBe(1626593820);

    picker.vm.$emit('update:modelValue', ['1626507420', '1626593820']);
    await nextTick();

    expect((wrapper.vm as any).values.start).toBe(1626507420);
    expect((wrapper.vm as any).values.end).toBe(1626593820);
  });
});
