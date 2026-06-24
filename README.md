# AllSafe - Secure File Encryption & Storage App

A React Native application for encrypting files locally and securely storing them on Google Drive or device storage.

## Features

- 🔐 **File Encryption**: Encrypt photos and videos with advanced encryption
- ☁️ **Google Drive Integration**: Upload encrypted files to Google Drive
- 📱 **Device Storage**: Store encrypted files locally on your device
- 📸 **Media Viewer**: View decrypted images with swipe gesture support
- 🎬 **Video Support**: Encrypt and decrypt video files
- 🔄 **Real-time Sync**: Synchronize encrypted files across platforms

## Prerequisites

- **Node.js** (v18 or higher)
- **npm** or **yarn**
- **Android Studio** (for Android) or **Xcode** (for iOS)
- **Java Development Kit (JDK)** (for Android)

## Installation

### 1. Clone the Repository

```bash
git clone https://github.com/ayushsharma20044/Allsafe.git
cd Allsafe
```

### 2. Install Dependencies

```bash
npm install
# OR
yarn install
```

### 3. Start the Development Server

```bash
npm start
# OR
yarn start
```

This will start the Metro bundler.

## Running the App

### Android

Open a new terminal and run:

```bash
npm run android
# OR
yarn android
```

### iOS

First, install CocoaPods dependencies:

```bash
bundle install
bundle exec pod install
```

Then run:

```bash
npm run ios
# OR
yarn ios
```

## Project Structure

```
Allsafe/
├── App.tsx                 # Main app component with navigation
├── drive.tsx               # Google Drive integration screen
├── encryption.tsx          # Device encryption/decryption screen
├── GoogleDriveService.ts   # Google Drive API service
├── SwipableImageModal.tsx  # Image viewer with swipe support
├── filesScreen.tsx         # File picker logic
├── package.json            # Project dependencies
├── babel.config.js         # Babel configuration
├── metro.config.js         # Metro bundler configuration
└── tsconfig.json          # TypeScript configuration
```

## Key Dependencies

- **@react-navigation**: Navigation stack
- **axios**: HTTP client for API calls
- **react-native-fs**: File system operations
- **react-native-image-picker**: Image/video selection
- **react-native-video**: Video playback
- **@react-native-async-storage**: Local storage
- **@react-native-google-signin**: Google authentication
- **react-native-reanimated**: Smooth animations

## Configuration

### Google Drive Setup

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/)
2. Enable Google Drive API
3. Create OAuth 2.0 credentials (Android/iOS)
4. Add credentials to the app configuration

### Native Module Setup

The app uses native modules for file encryption. These need to be configured for your platform:

- **Android**: Native Java/Kotlin modules in `android/` directory
- **iOS**: Swift modules in `ios/` directory

## Troubleshooting

### Metro Bundler Issues

```bash
npm start -- --reset-cache
```

### Permission Errors (Android)

Make sure to grant storage permissions in app settings.

### Build Errors

Clear build cache:

```bash
cd android && ./gradlew clean && cd ..
npm run android
```

## Development

### Code Style

Run ESLint to check code style:

```bash
npm run lint
```

### Running Tests

```bash
npm test
```

## Security Features

- ✅ File encryption using secure algorithms
- ✅ Google Drive OAuth 2.0 authentication
- ✅ Encrypted file storage
- ✅ Secure token management with AsyncStorage

## Contributing

Contributions are welcome! Please follow the existing code style and submit pull requests for any improvements.

## License

MIT

## Support

For issues and feature requests, please open an issue on GitHub.