import React, {useState, useEffect, useRef,useLayoutEffect} from 'react';
import {
  View,
  Button,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
  ActivityIndicator,
  Platform,
  NativeModules,
  Animated,
} from 'react-native';
import {
  signInWithGoogle,
  uploadFileToDrive,
  getPathFromContentUri,
  getValidAccessToken,
  listDriveFolders,
} from './GoogleDriveService';
import axios from 'axios';

import RNFS from 'react-native-fs';
import {useRoute} from '@react-navigation/native';
import {Buffer} from 'buffer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SwipableImageModal from './SwipableImageModal';
import {selectFiles} from './filesScreen';
import * as mime from 'react-native-mime-types'; // for guessing MIME type
import { pick } from '@react-native-documents/picker';

interface DriveItem {
  thumbnailLink: string;
  webContentLink?: string;
  id: string;
  name: string;
  directLink?: string;
}

const FolderItem = React.memo(
  ({item, onPress}: {item: DriveItem; onPress: () => void}) => (
    <TouchableOpacity style={styles.folder} onPress={onPress}>
      <Text style={styles.folderText}>📁 {item.name}</Text>
    </TouchableOpacity>
  ),
);

const FileItem = React.memo(
  ({
    item,
    accessToken,
    onPress,
  }: {
    item: DriveItem;
    accessToken: string;
    onPress: () => void;
  }) => (
    <TouchableOpacity onPress={onPress} style={styles.fileItemContainer}>
      <Image
        source={{
          uri: item.thumbnailLink || 'https://via.placeholder.com/150',
          headers: {Authorization: `Bearer ${accessToken}`},
        }}
        style={styles.imageThumbnail}
      />
      <Text style={styles.fileText}>{item.name}</Text>
    </TouchableOpacity>
  ),
);

const GoogleDriveApp = ({navigation}) => {
  const [folders, setFolders] = useState<DriveItem[]>([]);
  const [files, setFiles] = useState<DriveItem[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [currentFolderName, setCurrentFolderName] = useState<string | null>(
    null,
  );
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [swipeModalVisible, setSwipeModalVisible] = useState(false);
  const [swipeImages, setSwipeImages] = useState<string[]>([]);
  const [initialImageIndex, setInitialImageIndex] = useState(0);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);


  const route = useRoute();
  const {FileEncryption} = NativeModules;
  const [isFabOpen, setIsFabOpen] = useState(false);
  const buttonAnimation = useRef(new Animated.Value(0)).current;
  const [encryptedFiles, setEncryptedFiles] = useState(
    route.params?.encryptedFiles || null,
  );

  const [imageCache, setImageCache] = useState<{[key: string]: string}>({});

  useEffect(() => {
    const initializeGoogleSignIn = async () => {
      try {
        const storedToken = await AsyncStorage.getItem('googleAccessToken');
        if (storedToken) {
          console.log('✅ Using stored Google token:', storedToken);
          setAccessToken(storedToken);
          await fetchFoldersAndFiles(null, null);
        } else {
          console.log('🚀 No stored token found, requiring sign-in');
        }
      } catch (error) {
        console.error('❌ Error retrieving stored token:', error);
      }
    };

    initializeGoogleSignIn();
   
  }, []);
  useEffect(() => {
    if (accessToken) {
      console.log('✅ Current Access Token:', accessToken);
    } else {
      console.log('🚀 No accessToken found in state');
    }
  }, [accessToken]);  

  useLayoutEffect(() => {
    const isRoot = !currentFolderName || currentFolderName === "null"; // handles null, undefined, "", "null"
    
    navigation.setOptions({
      title: isRoot ? "Drive" : currentFolderName,
    });
  }, [currentFolderName]);

  
  const handleGoogleSignIn = async () => {
    try {
      const token = await signInWithGoogle();
      if (token) {
        console.log('🔑 Google Sign-In Successful! Storing Token:', token);
        await AsyncStorage.setItem('googleAccessToken', token);
        setAccessToken(token);
        await fetchFoldersAndFiles(null, null);
      }
    } catch (error) {
      console.error('❌ Google Sign-In Error:', error);
      Alert.alert('Error', 'Failed to sign in with Google.');
    }
  };

  const fetchFoldersAndFiles = async (
    parentFolderId: string | null = null,
    folderName: string | null = null,
  ) => {
    try {
      setIsLoading(true);
  
      const accessToken = await getValidAccessToken();
      if (!accessToken) {
        Alert.alert('Error', 'User not authenticated.');
        console.log('🚨 User not authenticated. Access token missing.');
        return;
      }
  
      // 📂 Query for folders
      const folderQuery = parentFolderId
        ? `'${parentFolderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`
        : `'root' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  
      // 📄 Query for files
      const fileQuery = parentFolderId
        ? `'${parentFolderId}' in parents and (name contains '.enc' or name contains '.venc') and trashed=false`
        : "(name contains '.enc' or name contains '.venc') and trashed=false";
  
      // ✅ Use your `listDriveFolders` function from service
      const foldersData = await listDriveFolders(folderQuery);
      const filesData = await listDriveFolders(fileQuery);
  
      const fetchedFolders = foldersData.map((folder: any) => ({
        id: folder.id,
        name: folder.name,
      }));
  
      const fetchedFiles = filesData.map((file: any) => ({
        id: file.id,
        name: file.name,
        directLink: `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`,
      }));
  
      setFolders(fetchedFolders);
      setFiles(fetchedFiles);
      setCurrentFolderId(parentFolderId);
      setCurrentFolderName(folderName);
  
    } catch (error) {
      Alert.alert('Error', 'Failed to fetch folders and files.');
      console.error('Error fetching folders and files:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwipeImages = async (selectedIndex: number) => {
    if (!accessToken) {
      Alert.alert('Error', 'User not authenticated.');
      return;
    }
  
    try {
      setIsLoading(true);
      console.log(`🟢 Loading selected id, ${files[selectedIndex].id}`);

      console.log(`📦 Selected File ID: ${files[selectedIndex].id}`); // ✅ LOG THE ID
  
      let imageUris: string[] = new Array(files.length).fill(null);
  
      // Ensure selected image is always visible, even before decryption
      imageUris[selectedIndex] = await getCachedImage(files[selectedIndex]);
  
      setSwipeImages(imageUris); // Set imageUris to show selected image immediately
      setInitialImageIndex(selectedIndex);
      setSwipeModalVisible(true);
  
      // Function to fetch and decrypt image (now returns the imageUri)
      const decryptAndCacheImage = async (file: any, index: number) => {
        if (imageCache[file.id]) {
          console.log(`✅ [Cache] Image ${file.name} already cached.`);
          return imageCache[file.id];
        }
  
        console.log(`⏳ [Fetching] Downloading & decrypting image: ${file.name}`);
        try {
          const response = await axios.get(file.directLink, {
            headers: { Authorization: `Bearer ${accessToken}` },
            responseType: 'arraybuffer',
          });
  
          const encryptedBase64 = Buffer.from(response.data).toString('base64');
          const decryptedBase64 = await FileEncryption.decryptFileOnline(encryptedBase64);
          if (!decryptedBase64) throw new Error('Decryption failed');
  
          const imageUri = `data:image/png;base64,${decryptedBase64}`;
          setImageCache((prev) => ({ ...prev, [file.id]: imageUri }));
          return imageUri;
        } catch (error) {
          console.error(`❌ [Error] Failed to decrypt image: ${file.name}`, error);
          return null; // Return null if error occurs
        }
      };
  
      // Load images in parallel (async)
      const imagePromises = files.map((file, index) => {
        if (!imageUris[index]) {
          return decryptAndCacheImage(file, index).then((imageUri) => {
            if (imageUri) {
              imageUris[index] = imageUri; // Update the specific index
            }
          });
        }
      });
  
      // Wait for all images to load
      await Promise.all(imagePromises);
  
      // Once all images are loaded, update the swipeImages state
      setSelectedFileId(files[selectedIndex].id);

      setSwipeImages([...imageUris]);
  
    } catch (error) {
      console.error('❌ [Error] Swipe modal failed:', error);
      Alert.alert('Error', 'Failed to prepare images for swiping.');
    } finally {
      setIsLoading(false);
    }
  };
  
  
  // Helper function to get cached image
  const getCachedImage = async (file: any) => {
    if (imageCache[file.id]) {
      return imageCache[file.id];
    }
    return null;
  };
  
  const pickEncFile = async () => {
    try {
      const [file] = await pick({
        type: ['application/octet-stream', '*/*'], // application/octet-stream for generic binary files like .enc
      });
  
      console.log('Selected file:', file);
      return file;
    } catch (err) {
      console.error('File pick error:', err);
    }
  };

  const pickEncFileAndUpload = async () => {
    try {
      const pickedFile = await pickEncFile(); // pickedFile contains uri, name, type
  
      if (!pickedFile || !pickedFile.uri) {
        console.error('❌ No file selected for upload.');
        Alert.alert('Error', 'No file selected.');
        return;
      }
  
      console.log('📄 File ready for upload:', pickedFile.uri);
  
      await handleFileUpload(pickedFile); // Pass the full file object
    } catch (error) {
      console.error('pickEncFileAndUpload error:', error.message || error);
      Alert.alert('Error', 'Something went wrong while picking and uploading.');
    }
  };
  
  let isUploading = false;

  const handleFileUpload = async (input = null) => {
    if (isUploading) {
      console.log('Upload in progress. Please wait.');
      return;  // Prevent multiple uploads
    }
    
    if (!accessToken || !currentFolderId) {
      Alert.alert('Error', 'User not authenticated or no folder selected.');
      return;
    }
  
    try {
      isUploading = true; // Set the flag to true when upload starts
  
      let selectedFileUri;
      let fileName = 'UnknownFile.enc';
      let fileType = 'application/octet-stream';
  
      if (typeof input === 'string') {
        selectedFileUri = input;
        fileName = selectedFileUri.split('/').pop() || fileName;
        fileType = mime.lookup(fileName) || fileType;
      } else if (input && input.uri) {
        selectedFileUri = input.uri;
        fileName = input.name || fileName;
        fileType = input.type || fileType;
      } else {
        const picked = await pickEncFile(); // fallback
        if (!picked || !picked.uri) {
          Alert.alert('Error', 'No file selected.');
          return;
        }
        selectedFileUri = picked.uri;
        fileName = picked.name || fileName;
        fileType = picked.type || fileType;
      }
  
      if (Platform.OS === 'android' && selectedFileUri.startsWith('content://')) {
        selectedFileUri = await getPathFromContentUri(selectedFileUri);
      }
  
      const fileExists = await RNFS.exists(selectedFileUri);
      if (!fileExists) throw new Error(`File does not exist: ${selectedFileUri}`);
  
      setIsLoading(true);
      await uploadFileToDrive(selectedFileUri, fileName, fileType, currentFolderId);
  
      Alert.alert('Success', 'File uploaded successfully!');
      setEncryptedFiles([]);
      fetchFoldersAndFiles(currentFolderId);
    } catch (err) {
      console.error('Upload Error:', err.message || err);
      Alert.alert('Error', 'Failed to upload the file.');
    } finally {
      isUploading = false; // Reset the flag once upload is complete
      setIsLoading(false);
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
  const rotate = buttonAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  const imageTranslateY = buttonAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [50, -20],
  });





  useEffect(() => {
    const uploadAllFiles = async () => {
      if (
        Array.isArray(encryptedFiles) &&
        encryptedFiles.length > 0 &&
        accessToken &&
        currentFolderId
      ) {
        for (const file of encryptedFiles) {
          await handleFileUpload(file);  // file can be a path or { uri, name, type }
        }
      }
    };
  
    uploadAllFiles();
  }, [encryptedFiles, accessToken, currentFolderId]);
  
  return (
    <View style={styles.container}>
      {isLoading ? (
        <ActivityIndicator size="large" color="#0000ff" />
      ) : (
        <>
          {!accessToken ? (
            <View style={styles.signinscreen}>
              <TouchableOpacity
                style={styles.googleButton}
                onPress={handleGoogleSignIn}>
                <Image
                  source={require('./assests/search.png')}
                  style={styles.icon}
                />
                <Text style={styles.buttonText}>Sign in with Google</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {currentFolderId && (
                <Button
                  title="Back to Parent Folder"
                  onPress={() => fetchFoldersAndFiles(null, null)}
                />
              )}

              <View>
                <FlatList
                  data={folders}
                  keyExtractor={item => item.id}
                  renderItem={({item}) => (
                    <FolderItem
                      item={item}
                      onPress={() => fetchFoldersAndFiles(item.id, item.name)}
                    />
                  )}
                />

                {currentFolderId && (
                  <FlatList
                    data={files}
                    keyExtractor={item => item.id}
                    renderItem={({item, index}) => (
                      <TouchableOpacity
                        onPress={() => handleSwipeImages(index)}
                        style={styles.fileItemContainer}>
                        <Text style={styles.fileText}>{item.name}</Text>
                      </TouchableOpacity>
                    )}
                  />
                )}
              </View>
            </>
          )}

          <View style={styles.fabContainer}>
            <Animated.View
              style={[
                styles.fabOptionButton,
                {
                  transform: [{translateY: imageTranslateY}],
                },
              ]}>
              <TouchableOpacity onPress={() => pickEncFileAndUpload()}>
                <Image
                  source={require('./assests/file.png')}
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

          <SwipableImageModal
            visible={swipeModalVisible}
            images={swipeImages}
            initialIndex={initialImageIndex}
            onClose={() => setSwipeModalVisible(false)}
            selectedFileId={selectedFileId} 
            
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#B0C4DE',
  },
  folder: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    justifyContent: 'space-between',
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
  folderText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1e88e5',
  },
  image: {
    width: 100,
    height: 100,
    borderRadius: 8,
    marginVertical: 10,
  },
  fileText: {
    fontSize: 14,
    color: '#333',
  },
  createFolderContainer: {
    marginTop: 20,
    padding: 10,
    backgroundColor: '#fff',
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },
  createFolderText: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  textInput: {
    height: 40,
    borderColor: '#ccc',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    marginBottom: 10,
    backgroundColor: '#f7f7f7',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  fullImage: {
    width: '90%',
    height: '70%',
    resizeMode: 'contain',
  },
  buttonContainer: {
    marginTop: 20,
    width: '90%',
    alignSelf: 'center',
  },
  fileItemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    justifyContent: 'space-between',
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
  imageThumbnail: {
    width: 50,
    height: 50,
    borderRadius: 8,
    marginRight: 10,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#5A9FD4',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 5,
    width: '80%',
  },
  icon: {
    width: 28,
    height: 28,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  signinscreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  uploadButtonContainer: {
    position: 'absolute',
    bottom: 20,
    right: 20,
  },
  uploadButton: {
    width: 60,
    height: 60,
    borderRadius: 30, // Makes it circular
    backgroundColor: '#5A9FD4',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5, // Adds shadow on Android
    shadowColor: '#000', // Adds shadow on iOS
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.3,
    shadowRadius: 3,
  },
  uploadButtonText: {
    fontSize: 30,
    color: '#fff',
    fontWeight: 'bold',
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
});
export default GoogleDriveApp;