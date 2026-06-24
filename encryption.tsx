import React, {useState, useRef, useEffect, useLayoutEffect} from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Alert,
  PermissionsAndroid,
  Platform,
  TouchableOpacity,
  Modal,
  FlatList,
  Animated,
} from 'react-native';
import RNFS from 'react-native-fs';
import {Asset} from 'react-native-image-picker';
import Video from 'react-native-video';
import {NativeModules} from 'react-native';
import SwipableImageModal from './SwipableImageModal';
import {selectFiles} from './filesScreen';

const {FileEncryption} = NativeModules;
const {FilePickerModule} = NativeModules;

interface FileItem {
  name: string;
  mimeType: string;
  size: number;
}

export default function DeviceScreen({navigation}) {
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [encryptedFilePath, setEncryptedFilePath] = useState<string | null>(
    null,
  );
  const [files, setFiles] = useState<string[]>([]);
  const [isFolderEmpty, setIsFolderEmpty] = useState(false);
  const [decryptedFileUri, setDecryptedFileUri] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'photo' | 'video' | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<Asset[]>([]);
  const [encryptedFiles, setEncryptedFiles] = useState<string[]>([]);
  const [decryptedFiles, setDecryptedFiles] = useState<string[]>([]);
  const folderPath = `${RNFS.DownloadDirectoryPath}/AllSafe`;
  const [isFabOpen, setIsFabOpen] = useState(false);
  const [showFlashCard, setShowFlashCard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const buttonAnimation = useRef(new Animated.Value(0)).current;
  const optionTranslateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    readFolder();
    fetchFiles();
  }, []);
  const navigateToDrive = () => {
    navigation.navigate('Drive');
  };

  const requestStoragePermission = async () => {
    if (Platform.OS === 'android' && Platform.Version < 30) {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
        {
          title: 'Storage Permission',
          message: 'App needs access to your storage',
          buttonPositive: 'OK',
        },
      );

      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }

    return FilePickerModule.requestStoragePermission();
  };

  const fetchFiles = async () => {
    setLoading(true);
    try {
      const directoryFiles = await RNFS.readDir(folderPath);

      const encFiles = directoryFiles
        .filter(file => /\.(enc|venc)$/i.test(file.name))
        .map(file => ({
          name: file.name,
          path: file.path,
        }));

      setFiles(encFiles);
      setIsFolderEmpty(encFiles.length === 0);
      setError(null);
    } catch (error) {
      console.error('❌ Error fetching files:', error);
      setError('Failed to load files.');
    } finally {
      setLoading(false);
    }
  };

  const decryptSelectedFile = async encryptedFilePath => {
    console.log('🔍 Received encryptedFilePath:', encryptedFilePath);

    if (!encryptedFilePath || typeof encryptedFilePath !== 'string') {
      Alert.alert('Error', `Invalid file selected for decryption.`);
      return;
    }

    setLoading(true);
    setLoadingText('Decrypting the file, please wait...');

    try {
      const fileExtension = encryptedFilePath.endsWith('.venc') ? 'mp4' : 'png';
      const mediaTypeFromExtension = fileExtension === 'mp4' ? 'video' : 'image';

      const decryptedBase64 = await FileEncryption.decryptFileToBase64(
        encryptedFilePath,
      );
      if (!decryptedBase64) {
        throw new Error('Decryption returned empty data');
      }

      console.log('✅ Decryption successful');

      const decryptedFileUri = `data:${mediaTypeFromExtension}/${fileExtension};base64,${decryptedBase64}`;

      const existingIndex = decryptedFiles.indexOf(decryptedFileUri);
      if (existingIndex !== -1) {
        console.log('🔄 File already decrypted, opening it.');
        setSelectedImageIndex(existingIndex);
        setDecryptedFileUri(decryptedFileUri);
        setMediaType(fileExtension === 'mp4' ? 'video' : 'photo');
        setIsModalVisible(true);
        setLoading(false);
        return;
      }

      const newDecryptedFiles = [...decryptedFiles, decryptedFileUri];
      setDecryptedFiles(newDecryptedFiles);
      setSelectedImageIndex(newDecryptedFiles.length - 1);

      setDecryptedFileUri(decryptedFileUri);
      setMediaType(fileExtension === 'mp4' ? 'video' : 'photo');

      setIsModalVisible(true);
    } catch (err) {
      console.error('❌ Decryption Error:', err);
      Alert.alert('Error', `File decryption failed: ${err.message}`);
    } finally {
      setLoading(false);
      setLoadingText('');
    }
  };

  const handleFileSelection = async (type: 'photo' | 'video') => {
    const selectedFiles = await selectFiles(type);

    if (selectedFiles) {
      setSelectedFiles(selectedFiles);
      setMediaType(type);
      setEncryptedFiles([]);
      setDecryptedFiles([]);
      setShowFlashCard(true);
    } else {
      Alert.alert('Error', `No ${type} selected.`);
    }
  };
  const encryptFiles = async () => {
    if (selectedFiles.length === 0) {
      Alert.alert('Error', 'Please select files first.');
      return;
    }

    setLoading(true);
    setLoadingText('Encrypting files, please wait...');
    setShowFlashCard(false);
    const encryptedPaths: string[] = [];

    try {
      for (const file of selectedFiles) {
        const fileUri = file.uri?.replace('file://', '');
        if (!fileUri) continue;

        const fileName = file.fileName || `unknown_${Date.now()}`;
        const fileParts = fileName.split('.');
        const baseFileName = fileParts.slice(0, -1).join('.') || 'unknown';
        const originalExtension = fileParts.pop()?.toLowerCase() || '';
        const fileExtension = ['jpg', 'jpeg', 'png'].includes(originalExtension)
          ? `${originalExtension}.enc`
          : mediaType === 'video'
          ? `${originalExtension}.venc`
          : `${originalExtension}.enc`;

        const allSafeFolder = `${RNFS.DownloadDirectoryPath}/AllSafe`;

        if (!(await RNFS.exists(allSafeFolder))) {
          await RNFS.mkdir(allSafeFolder);
        }

        const initialFilePath = `${allSafeFolder}/${baseFileName}.${fileExtension}`;

        const getUniqueFilePath = async (filePath: string) => {
          let counter = 1;
          let uniqueFilePath = filePath;

          while (await RNFS.exists(uniqueFilePath)) {
            uniqueFilePath = `${allSafeFolder}/${baseFileName}(${counter}).${fileExtension}`;
            counter++;
          }
          return uniqueFilePath;
        };

        const encryptedFilePath = await getUniqueFilePath(initialFilePath);
        console.log('Generated encrypted file path:', encryptedFilePath);
        const resultPath = await FileEncryption.encryptFile(
          fileUri,
          encryptedFilePath,
        );
        console.log('Encryption result path:', resultPath);
        setEncryptedFilePath(resultPath);
        encryptedPaths.push(encryptedFilePath);
      }

      setEncryptedFiles([]);
      setEncryptedFilePath([]);
      readFolder();
      Alert.alert(
        'Success',
        `Files encrypted successfully. Saved to AllSafe Folder on Device`,
      );
    } catch (err) {
      console.error('Encryption Error:', err);
      Alert.alert('Error', `File encryption failed: ${err.message}`);
    } finally {
      setLoading(false);
      setLoadingText('');
    }
  };
  const toggleSelection = filePath => {
    setEncryptedFiles(prevSelected => {
      console.log(encryptedFiles);
      const updatedFiles = prevSelected.includes(filePath)
        ? prevSelected.filter(path => path !== filePath)
        : [...prevSelected, filePath];

      if (updatedFiles.length === 0) {
        setShow(false);
      } else {
        setShow(true);
      }

      console.log(updatedFiles);
      return updatedFiles;
    });
  };
  const deleteMultiplefiles = async (filePathsArray) => {
    try {
      console.log('Starting deletion of files from array...');
  
      for (const filePath of filePathsArray) {
        console.log(filePath);
        console.log('Checking file:', filePath);
        const fileExists = await RNFS.exists(filePath);
        if (fileExists) {
          console.log('Deleting file:', filePath);
          await RNFS.unlink(filePath);
        } else {
          console.log('File not found, skipping:', filePath);
        }
      }
  
      console.log('Finished deleting files.');
      setEncryptedFiles([]);
      fetchFiles();
      
    } catch (error) {
      console.error('Error deleting files:', error);
    }
  };
  

  const decryptFiles = async encryptedFilePaths => {
    if (!encryptedFilePaths || encryptedFilePaths.length === 0) {
      Alert.alert('Error', 'No files to decrypt.');
      return;
    }
  
    console.log('Decrypting files:', encryptedFilePaths);
  
    let decryptedFilePaths = [];
    let decryptedFileNames = [];
    let failedDecryptions = [];
  
    for (const encryptedFilePath of encryptedFilePaths) {
      let originalExtension = 'unknown';
      const fileName = encryptedFilePath.split('/').pop() || '';
  
      // Match .enc or .venc extension
      let cleanedFileName = fileName;
      if (fileName.endsWith('.enc')) {
        cleanedFileName = fileName.slice(0, -4); // remove .enc
      } else if (fileName.endsWith('.venc')) {
        cleanedFileName = fileName.slice(0, -5); // remove .venc
      }
  
      // Try to extract original extension
      const lastDotIndex = cleanedFileName.lastIndexOf('.');
      if (lastDotIndex !== -1) {
        originalExtension = cleanedFileName.slice(lastDotIndex + 1);
      }
  
      const decryptedFilePath = `${RNFS.DownloadDirectoryPath}/AllSafe/decrypted_${cleanedFileName}`;
  
      try {
        await FileEncryption.decryptFile(encryptedFilePath, decryptedFilePath);
        decryptedFilePaths.push(decryptedFilePath);
        decryptedFileNames.push(cleanedFileName);
      } catch (err) {
        console.error(`Decryption failed for ${encryptedFilePath}:`, err);
        failedDecryptions.push(encryptedFilePath);
      }
    }
  
    if (decryptedFilePaths.length > 0) {
      setDecryptedFiles(prevFiles => [...prevFiles, ...decryptedFilePaths]);
  
      setSelectedFiles([]);
      setEncryptedFiles([]);
  
      Alert.alert(
        'Success',
        `Decrypted files:\n${decryptedFileNames.join('\n')}`,
      );
    } else {
      Alert.alert('Error', 'No files were decrypted.');
    }
  };
  
  const decryptFile = selectedFile => {
    setEncryptedFiles(prevFiles => {
      const updatedFiles = [...prevFiles, selectedFile];
      decryptFiles(updatedFiles);
      return updatedFiles;
    });
  };

  const readFolder = async () => {
    try {
      const hasPermission = await requestStoragePermission();
      if (!hasPermission) return;

      await checkAndCreateFolder();

      const exists = await RNFS.exists(folderPath);
      if (!exists) {
        setFiles([]);
        setIsFolderEmpty(true);
        return;
      }

      const directoryFiles = await RNFS.readDir(folderPath);

      const encFiles = directoryFiles
        .filter(file => /\.(enc|venc)$/i.test(file.name))
        .map(file => ({
          name: file.name,
          path: file.path,
        }));

      setFiles(encFiles);
      setIsFolderEmpty(encFiles.length === 0);
    } catch (error) {
      console.error('❌ Error reading folder:', error);
      setFiles([]);
      setIsFolderEmpty(true);
    }
  };

  const checkAndCreateFolder = async () => {
    try {
      const exists = await RNFS.exists(folderPath);
      if (!exists) {
        await RNFS.mkdir(folderPath);
        console.log('✅ Folder created:', folderPath);
      }
    } catch (error) {
      console.error('❌ Error creating folder:', error);
    }
  };
  const toggleFab = () => {
    const toValue = isFabOpen ? 0 : 1;

    Animated.timing(buttonAnimation, {
      toValue,
      duration: 300,
      useNativeDriver: true,
    }).start();

    setIsFabOpen(!isFabOpen);
  };
  const deleteFile = async (filePath) => {
    try {
      // Log filePath to verify it's correct
      console.log('Attempting to delete file at path:', filePath);

      // Check if the file exists
      const fileExists = await RNFS.exists(filePath);
      if (fileExists) {
        console.log(`File exists, attempting to delete: ${filePath}`);
        await RNFS.unlink(filePath);
        fetchFiles(); // Refresh the file list after deletion
      } else {
        console.log('File does not exist:', filePath);
      }
    } catch (error) {
      console.error('Error deleting file:', error);
    }
  };

  useLayoutEffect(() => {
    if (show === false || encryptedFiles.length === 0) {
      navigation.setOptions({
        title: 'Device',
        headerRight: () => null,
      });
    } else {
      navigation.setOptions({
        title: 'Device',
        headerRight: () => (
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
            <TouchableOpacity
              onPress={() => {
                if (encryptedFiles.length > 0) {
                  setEncryptedFiles([]);
                  navigation.navigate('Drive', {encryptedFiles});
                } else {
                  navigateToDrive();
                }
              }}
              style={styles.drivebutton}>
              <Image
                source={require('./assests/google-drive.png')}
                style={styles.icon}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.drivebutton,
                encryptedFiles.length === 0 || loading
                  ? styles.disabledButton
                  : {},
              ]}
              onPress={() => decryptFiles(encryptedFiles)}
              disabled={encryptedFiles.length === 0 || loading}>
              <Image
                source={require('./assests/open.png')}
                style={styles.icon}
              />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => deleteMultiplefiles(encryptedFiles)}>
              <Image
                source={require('./assests/delete.png')}
                style={styles.icon}
              />
            </TouchableOpacity>
          </View>
        ),
      });
    }
  }, [navigation, encryptedFiles, loading]);



  const rotate = buttonAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  const imageTranslateY = buttonAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [50, -20],
  });

  const videoTranslateY = buttonAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [100, -40],
  });
  

  return (
    <View style={[styles.container]}>
      <Modal transparent visible={showFlashCard} animationType="fade">
        <View style={styles.modalBackground}>
          <View style={styles.flashCard}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setShowFlashCard(false)}>
              <Text style={styles.cancelButtonText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.flashCardTitle}>Encrypting These Files:</Text>
            <FlatList
              data={selectedFiles}
              keyExtractor={item =>
                item.fileName || item.path || Math.random().toString()
              }
              renderItem={({item}) => (
                <View style={[styles.fileContainer]}>
                  <Text style={styles.fileName}>{item.fileName}</Text>
                </View>
              )}
            />
            <TouchableOpacity
              style={[
                styles.button,
                selectedFiles.length === 0 || loading
                  ? styles.disabledButton
                  : {},
              ]}
              onPress={encryptFiles}
              disabled={selectedFiles.length === 0 || loading}>
              <Text style={styles.buttonText}>
                Encrypt {selectedFiles.length === 1 ? 'File' : 'Files'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {decryptedFiles.length > 0 && mediaType === 'photo' && (
        <View style={[styles.decryptedImagesContainer]}>
          <Text style={styles.sectionTitle}>Decrypted Images</Text>
          <FlatList
            data={decryptedFiles}
            horizontal
            keyExtractor={(item, index) => `decrypted-${index}`}
            renderItem={({item, index}) => (
              <TouchableOpacity
                onPress={() => {
                  setSelectedImageIndex(index);
                  setIsModalVisible(true);
                }}>
                <Image source={{uri: item}} style={styles.thumbnail} />
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {loading && <Text style={styles.loadingText}>{loadingText}</Text>}

      {decryptedFileUri && mediaType === 'video' && (
        <TouchableOpacity onPress={() => setIsFullScreen(true)}>
          <Video
            source={{uri: decryptedFileUri}}
            style={[styles.video]}
            controls
            resizeMode="contain"
          />
        </TouchableOpacity>
      )}


      <SwipableImageModal
        visible={isModalVisible}
        images={decryptedFiles}
        initialIndex={selectedImageIndex}
        onClose={() => setIsModalVisible(false)}
        mediaType={mediaType}
      />

      <View style={styles.mainContainer}>
        {isFolderEmpty ? (
          <Text style={styles.emptyText}>📂 No .enc files found.</Text>
        ) : (
          <FlatList
            data={files}
            keyExtractor={item => item.path || Math.random().toString()}
            renderItem={({item}) => (
              <View>
                <TouchableOpacity
                  style={[
                    styles.fileContainer,
                    encryptedFiles.includes(item.path) && styles.selectedFile,
                  ]}
                  onPress={() => {
                    if (encryptedFiles.length === 0) {
                      decryptSelectedFile(item.path);
                    } else {
                      toggleSelection(item.path);
                    }
                  }}
                  onLongPress={() => toggleSelection(item.path)}>
                  <Text style={styles.fileName}>{item.name}</Text>
                  {encryptedFiles.length === 0 && (
                    <>
                      <TouchableOpacity onPress={() => decryptFile(item.path)}>
                        <Image
                          source={require('./assests/open.png')}
                          style={styles.icon}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => deleteFile(item.path)}>
                        <Image
                          source={require('./assests/delete.png')}
                          style={styles.icon}
                        />
                      </TouchableOpacity>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          />
        )}
      </View>

      <View style={styles.fabContainer}>
        <Animated.View
          style={[
            styles.fabOptionButton,
            {
              transform: [{translateY: videoTranslateY}],
            },
          ]}>
          <TouchableOpacity onPress={() => handleFileSelection('video')}>
            <Image
              source={require('./assests/add-video.png')}
              style={styles.icon}
            />
          </TouchableOpacity>
        </Animated.View>
        <Animated.View
          style={[
            styles.fabOptionButton,
            {
              transform: [{translateY: imageTranslateY}],
            },
          ]}>
          <TouchableOpacity onPress={() => handleFileSelection('photo')}>
            <Image
              source={require('./assests/image.png')}
              style={styles.icon}
            />
          </TouchableOpacity>
        </Animated.View>

        <TouchableOpacity style={styles.fab} onPress={toggleFab}>
          <Animated.Text style={[styles.fabText, {transform: [{rotate}]}]}>
            +
          </Animated.Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#B0C4DE',
  },
  mainContainer: {
    flex: 1,
    width: '100%',
    padding: 10,
    backgroundColor: '#B0C4DE',
  },
  headerButton: {
    marginRight: 15,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  uriText: {
    fontSize: 14,
    color: 'gray',
    marginVertical: 10,
  },
  item: {
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#ccc',
  },
  text: {
    fontSize: 16,
    color: '#000',
  },
  errorText: {
    fontSize: 16,
    color: 'red',
    textAlign: 'center',
    marginTop: 10,
  },
  button: {
    backgroundColor: '#5A9FD4',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginVertical: 8,
    width: '50%',
    alignItems: 'center',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  icon: {
    width: 28,
    height: 28,
  },
  disabledButton: {
    backgroundColor: '#B0C4DE',
  },
  loadingText: {
    fontSize: 16,
    color: 'gray',
    marginTop: 10,
  },
  image: {
    width: 200,
    height: 200,
    marginTop: 10,
    borderRadius: 8,
  },
  video: {
    width: 300,
    height: 200,
    marginTop: 10,
    borderRadius: 8,
  },
  fullScreenContainer: {
    backgroundColor: 'black',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullScreenImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  closeButton: {
    position: 'absolute',
    top: 40,
    right: 20,
    zIndex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 20,
  },
  closeButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: 'black',
  },
  fullScreenVideo: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  fileListContainer: {
    marginTop: 10,
    backgroundColor: '#E8E8E8',
    padding: 10,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
  },
  fileListTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  fileName: {
    fontSize: 14,
    color: '#333',
  },
  selectedFile: {
    backgroundColor: '#B0C4DE',
  },
  decryptedImagesContainer: {
    height: 150,
    marginTop: 20,
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  thumbnail: {
    width: 80,
    height: 80,
    marginRight: 10,
    borderRadius: 8,
  },
  fabContainer: {
    position: 'absolute',
    bottom: 30,
    right: 30,
    alignItems: 'center',
  },
  fab: {
    backgroundColor: '#5A9FD4',
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.3,
    shadowRadius: 3,
    zIndex: 1,
  },
  fabText: {
    fontSize: 32,
    color: 'white',
  },
  fabOptionButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#5A9FD4',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.3,
    shadowRadius: 3,
  },
  fabOptionText: {
    color: 'white',
    fontSize: 12,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    marginTop: 20,
  },
  fileContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    justifyContent: 'space-between',
    height: 40,
    padding: 10,
    marginVertical: 5,
    borderRadius: 5,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
    width: '100%',
  },
  modalBackground: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  flashCard: {
    width: '80%',
    maxHeight: '80%',
    padding: 20,
    backgroundColor: 'white',
    borderRadius: 10,
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: {width: 0, height: 4},
  },
  flashCardTitle: {fontSize: 18, fontWeight: 'bold', marginBottom: 10},

  encryptButton: {
    marginTop: 15,
    backgroundColor: '#03DAC5',
    padding: 10,
    borderRadius: 8,
  },
  drivebuttoncontainer: {
    width: '100%',
    alignItems: 'flex-end',
    paddingHorizontal: 10,
  },
  drivebutton: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    height: 50,
    width: 50,
    borderRadius: 50,
  },
  cancelButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FF5252',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: {width: 0, height: 2},
  },

  cancelButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
});