// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Linking, ScrollView} from 'react-native';
import {PageContainer} from '../../../src/host/shared/rewind-ui/components';
import UserProfileHeader, {
  UserProfileAction,
} from '../../../src/host/shared/catalog-ui/UserProfileHeader';
import locales from '../../../src/host/shared/rewind-ui/locales';
import type {ScreenProps} from '../../../src/host/shared/rewind-ui/navigation/types';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';

export default function QQUserProfile({route, navigation}: ScreenProps<'QQUserInfo'>) {
  const profile = route.params;
  const id = profile.encrypt_uin;
  return (
    <PageContainer title="用户资料" goBack={navigation.goBack}>
      <ScrollView>
        <UserProfileHeader
          name={profile.title}
          avatar={profile.pic?.replace(/^http:/, 'https:')}
          source={locales.QQ_MUSIC}
          subtitle={profile.fans_title}
        >
          {id && (
            <UserProfileAction
              label="打开 QQ 音乐主页"
              link
              onPress={() =>
                void Linking.openURL(
                  'https://i.y.qq.com/n2/m/share/profile_v2/index.html?encrypt_uin=' +
                    encodeURIComponent(id),
                ).catch((error: unknown) => toast(errorMessage(error)))
              }
            />
          )}
        </UserProfileHeader>
      </ScrollView>
    </PageContainer>
  );
}
