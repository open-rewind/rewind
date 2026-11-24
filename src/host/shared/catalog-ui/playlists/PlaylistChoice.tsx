import Text from '../../rewind-ui/components/Text';
import 'react';
import 'react-native';
import TouchableScale from '../../rewind-ui/components/TouchableScale';
const FComponent = function ({
  onPress,
  content,
}: {
  onPress?: () => void;
  content?: React.ReactNode;
}) {
  return (
    <TouchableScale onPress={onPress}>
      <Text
        style={{
          fontSize: 18,
          marginTop: '15%',
          marginBottom: 10,
          fontWeight: 'bold',
        }}
      >
        {content}
      </Text>
    </TouchableScale>
  );
};
export default FComponent;
