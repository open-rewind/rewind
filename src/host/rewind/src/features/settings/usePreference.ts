// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useRef, useState} from 'react';
import {storage} from '../../../../shared/rewind-ui/storage';
import {toast} from '../../../../shared/rewind-ui/native/toast';
import {errorMessage} from '../../../../shared/rewind-ui/utils/types';

export function usePreference<T>(
  key: string,
  read: () => Promise<T>,
  onSaved?: (value: T) => void,
) {
  const [values, setValues] = useState<T>();
  const [failure, setFailure] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    let current = true;
    mounted.current = true;
    setFailure('');
    void read().then(
      (data) => {
        if (current) setValues(data);
      },
      (error) => {
        if (current) setFailure(errorMessage(error));
      },
    );
    return () => {
      current = false;
      mounted.current = false;
    };
  }, [attempt, read]);
  const save = async (next: T) => {
    if (saving.current) return false;
    saving.current = true;
    setPending(true);
    try {
      await storage.save({key, data: next});
      if (mounted.current) setValues(next);
      onSaved?.(next);
      return true;
    } catch (error) {
      toast('设置保存失败：' + errorMessage(error));
      return false;
    } finally {
      saving.current = false;
      if (mounted.current) setPending(false);
    }
  };
  return {values, save, failure, pending, retry: () => setAttempt((previous) => previous + 1)};
}
