// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useEffect, useState} from 'react';
import {SettingItem} from '../components';
import {listSources, type InstalledSource} from './sources';
import type {Navigation} from '../navigation/types';
import {errorMessage} from '../utils/types';

export default function NavigationEntries({navigation}: {navigation: Navigation}) {
  const [sources, setSources] = useState<InstalledSource[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let mounted = true;
    listSources()
      .then((items) => {
        if (mounted) setSources(items);
      })
      .catch((reason) => {
        if (mounted) setError(errorMessage(reason));
      });
    return () => {
      mounted = false;
    };
  }, []);
  return (
    <>
      {error ? (
        <SettingItem title={error} />
      ) : (
        sources
          .filter((source) => source.enabled)
          .flatMap(({manifest}) =>
            (manifest.pages || []).map((page) => (
              <SettingItem
                key={manifest.id + '/' + page.id}
                title={page.title}
                onPress={() =>
                  navigation.navigate('SourceSearch', {
                    id: manifest.id,
                    name: page.title,
                    view: page.view,
                  })
                }
              />
            )),
          )
      )}
    </>
  );
}
