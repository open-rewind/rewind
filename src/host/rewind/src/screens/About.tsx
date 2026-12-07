import {toast} from '../../../shared/rewind-ui/native/toast';
import Text from '../../../shared/rewind-ui/components/Text';
import LottieView from 'lottie-react-native';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as Scrolling from '../../../shared/rewind-ui/components/Scrolling';
import TouchableScale from '../../../shared/rewind-ui/components/TouchableScale';
import * as Index from '../../../shared/rewind-ui/components/index';
import Placeholders from './about/Placeholders';
import icons from '../../../shared/rewind-ui/theme/icons';
import locales from '../../../shared/rewind-ui/locales/index';
import * as endpoints from '../../../shared/catalog-ui/services/endpoints';
import * as infoModule from '../../../shared/rewind-ui/native/info';
import linkData from './about/linkData';
import CreditsSection from './about/CreditsSection';
import LinkList from './about/LinkList';
import styles from './about/styles';
import loading from '../../../shared/rewind-ui/assets/animations/loading';
import type {ScreenProps} from '../../../shared/rewind-ui/navigation/types';
import {useDisplayColors} from '../../../shared/rewind-ui/theme/useDisplayColors';
import {ReducedMotionContext} from '../../../shared/rewind-ui/theme/motion';

function logoSource(color: string, animate: boolean) {
  const rgb = Number.parseInt(color.slice(1), 16);
  const stroke = [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1];
  return {
    ...loading,
    op: animate ? 61 : 1,
    layers: loading.layers.map((layer) => ({
      ...layer,
      shapes: layer.shapes.map((group) => ({
        ...group,
        it: group.it
          .filter((shape) => animate || shape.ty !== 'tm')
          .map((shape) => {
            if (shape.ty === 'st') return {...shape, c: {a: 0, k: stroke, ix: 3}};
            if (shape.ty === 'tm') return {...shape, s: {a: 0, k: 0, ix: 1}};
            return shape;
          }),
      })),
    })),
  };
}

function AboutLogo({speed, onPress}: {speed: number; onPress(): void}) {
  const colors = useDisplayColors();
  const reducedMotion = React.useContext(ReducedMotionContext);
  const [drawingColor, setDrawingColor] = React.useState<string>();
  const animate = drawingColor === colors.text && !reducedMotion;
  const source = React.useMemo(() => logoSource(colors.text, animate), [colors.text, animate]);
  React.useEffect(() => setDrawingColor(undefined), [colors.text, reducedMotion]);
  return (
    <TouchableScale
      accessible
      accessibilityRole={reducedMotion ? 'image' : 'button'}
      accessibilityLabel={reducedMotion ? '回听 OpenRewind' : locales.PLAY_REWIND_LOGO}
      accessibilityState={{busy: animate}}
      disabled={reducedMotion || animate}
      onPress={() => {
        setDrawingColor(colors.text);
        onPress();
      }}
    >
      <LottieView
        key={animate ? 'draw' : 'still'}
        source={source}
        loop={false}
        autoPlay={animate}
        style={styles.lottieView}
        speed={speed}
        onAnimationFinish={() => setDrawingColor(undefined)}
        onAnimationFailure={() => setDrawingColor(undefined)}
      />
    </TouchableScale>
  );
}

class About extends React.PureComponent<ScreenProps<'About'>, {speed: number; ended: boolean}> {
  _scrollView: Scrolling.SpringScrollView | null = null;
  ICON_SIZE = 27;
  state = {
    speed: 1,
    ended: false,
  };
  linking = function (e: string) {
    ReactNative.Linking.openURL(e);
  };
  onHelp = () => {
    return this.props.navigation.navigate('Tip');
  };
  goBack = () => {
    return this.props.navigation.goBack();
  };
  onTop = () => {
    return this._scrollView?.scrollToBegin();
  };
  onThanks = () => {
    return this.props.navigation.navigate('Tip', {
      url: `${endpoints.HOST_PAGE}/thanks`,
    });
  };
  onSpeedUp = () => {
    let speed = this.state.speed + 1;
    let ended = this.state.ended;
    if (speed % 5 == 0) {
      toast(`${speed}x……`);
    }
    if (speed >= 100) {
      speed = 1;
      ended = false;
    } else if (speed >= 50) {
      ended = true;
    }
    this.setState({
      speed,
      ended,
    });
  };
  renderAll = () => {
    return (
      <React.Fragment>
        {linkData.sites.map((e, key) => (
          <CreditsSection
            key={key}
            onPress={() => {
              return this.linking(e.url);
            }}
            renderAvatar={() => {
              return <Index.Icon name={e.icon} size={this.ICON_SIZE} style={styles.avatar} />;
            }}
            title={e.name}
            subtitle={e.url}
          />
        ))}
        <Index.Title style={[styles.title]}>{'相关的人'}</Index.Title>
        {this.renderPersons()}
        <Index.Title style={[styles.title]}>{'开源库'}</Index.Title>
        <CreditsSection
          onPress={this.onThanks}
          renderAvatar={() => {
            return (
              <Index.Icon name={icons.HEART_OUTLINE} size={this.ICON_SIZE} style={styles.avatar} />
            );
          }}
          title={'点击查看'}
          subtitle={`${endpoints.HOST_PAGE}/thanks`}
        />
        <Index.EmptyFooter />
      </React.Fragment>
    );
  };
  renderPersons = () => {
    return linkData.persons.map(({name, avatarUrl}) => (
      <ReactNative.View key={name} style={styles.person}>
        <ReactNative.View
          style={styles.personAvatar}
          importantForAccessibility="no-hide-descendants"
        >
          <Index.Icon name={icons.ACCOUNT} size={24} color="rgba(255,255,255,0.7)" />
          <ReactNative.Image source={{uri: avatarUrl}} style={styles.personImage} />
        </ReactNative.View>
        <Text style={styles.personName}>{name}</Text>
      </ReactNative.View>
    ));
  };
  render() {
    const state = this.state;
    const {ended, speed} = state;
    return (
      <Index.PageContainer
        title={ended ? '■ ■ ■' : locales.ABOUT}
        goBack={this.goBack}
        onTop={this.onTop}
        rightIcon={{
          name: icons.HELP_CIRCLE_OUTLINE,
          onPress: this.onHelp,
        }}
        blur={true}
      >
        <Scrolling.SpringScrollView
          ref={(t) => {
            this._scrollView = t;
          }}
          style={{
            padding: 15,
          }}
        >
          <ReactNative.View style={styles.lottieContainer}>
            <AboutLogo speed={speed} onPress={this.onSpeedUp} />
            {ended ? (
              <Placeholders.Text style={[styles.text, styles.version]} numbers={3} />
            ) : (
              React.createElement(
                Text,
                {
                  style: [styles.text, styles.version],
                },
                infoModule.versionName,
              )
            )}
          </ReactNative.View>
          {ended ? <LinkList info={linkData} /> : this.renderAll()}
        </Scrolling.SpringScrollView>
      </Index.PageContainer>
    );
  }
}
export default About;
