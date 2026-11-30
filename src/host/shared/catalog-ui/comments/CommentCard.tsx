import Text from '../../rewind-ui/components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../../rewind-ui/components/index';
import {palette} from '../../rewind-ui/theme/constants';
import type {FormattedComment, CommentItem, CommentReply} from './formatItem';
class CommentCard extends React.PureComponent<
  FormattedComment & {onUserInfo(item?: CommentItem | CommentReply): void; item?: CommentItem}
> {
  render() {
    const props = this.props;
    const {content, time, userName, userAvatar, beReplieds, onUserInfo, item} = props;
    return (
      <ReactNative.View style={c.comment}>
        <ReactNative.View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <ReactNative.TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${userName}的资料`}
            onPress={function () {
              return onUserInfo(item);
            }}
          >
            <ReactNative.View
              style={{
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ReactNative.Image
                source={{
                  uri: userAvatar,
                }}
                style={c.userAvatar}
              />
            </ReactNative.View>
          </ReactNative.TouchableOpacity>
          <ReactNative.View style={c.nickItem}>
            <components.Selectable style={c.nickname}>{userName}</components.Selectable>
            <Text style={c.timestamp}>{time}</Text>
          </ReactNative.View>
        </ReactNative.View>
        <ReactNative.View style={c.content}>
          <components.Selectable style={c.subtitle}>{content}</components.Selectable>
          {beReplieds
            ? beReplieds.map((e, key) => (
                <ReactNative.View style={c.replied} key={key}>
                  <ReactNative.View style={c.repliedUser}>
                    <ReactNative.TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`${e.user.nickname}的资料`}
                      onPress={function () {
                        return onUserInfo(e);
                      }}
                    >
                      <ReactNative.Image
                        source={{
                          uri: `${e.user.avatarUrl}?param=100y100`,
                        }}
                        style={c.repliedAvatar}
                      />
                    </ReactNative.TouchableOpacity>
                    <components.Selectable>{e.user.nickname}</components.Selectable>
                  </ReactNative.View>
                  <components.Selectable style={c.subtitle}>
                    {e.content ?? '评论内容不可用'}
                  </components.Selectable>
                </ReactNative.View>
              ))
            : null}
        </ReactNative.View>
      </ReactNative.View>
    );
  }
}
export default CommentCard;
const c = ReactNative.StyleSheet.create({
  comment: {
    marginHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: ReactNative.StyleSheet.hairlineWidth,
    borderBottomColor: palette.border,
  },
  content: {
    flex: 1,
    paddingLeft: 42,
    paddingTop: 4,
  },
  nickItem: {
    marginLeft: 10,
  },
  replied: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
  },
  subtitle: {
    color: palette.text,
    fontSize: 15,
    lineHeight: 22,
  },
  userAvatar: {
    height: 32,
    width: 32,
    borderRadius: 16,
  },
  repliedUser: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
  },
  repliedAvatar: {
    height: 30,
    width: 30,
    borderRadius: 15,
    marginRight: 10,
  },
  timestamp: {
    fontSize: 12,
    color: palette.secondaryText,
  },
  nickname: {
    color: palette.text,
    fontWeight: '600',
    fontSize: 15,
  },
});
