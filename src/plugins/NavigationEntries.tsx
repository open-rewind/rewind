// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useContext} from 'react';
import {SettingItem} from '../components';
import {ComponentsContext} from './components';
import {sourcePages} from './pages';
import type {Navigation} from '../navigation/types';

export default function NavigationEntries({navigation}: {navigation: Navigation}) {
  const {sources = []} = useContext(ComponentsContext);
  return (
    <>
      {sources.flatMap((manifest) =>
        sourcePages(manifest).map((page, index) => (
          <SettingItem
            key={manifest.id + '/' + index}
            title={page.name}
            onPress={() => navigation.navigate('SourceSearch', page)}
          />
        )),
      )}
    </>
  );
}
