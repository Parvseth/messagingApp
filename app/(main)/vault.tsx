import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  Modal,
  TextInput,
  Alert,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

const { width } = Dimensions.get('window');
const PHOTO_GAP = 8;
const PHOTO_SIZE = (width - PHOTO_GAP * 3) / 2;

// Mock data
const mockPhotos = [
  { id: '1', uri: 'https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?w=400&q=80' },
  { id: '2', uri: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&q=80' },
  { id: '3', uri: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&q=80' },
  { id: '4', uri: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&q=80' },
];

const mockTodos = [
  { id: '1', text: 'Groceries (Milk, Eggs, Bread)', completed: false },
  { id: '2', text: 'Book flights for weekend trip', completed: true },
  { id: '3', text: 'Call the plumber', completed: false },
];

export default function VaultScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<'gallery' | 'todos'>('gallery');
  const [todos, setTodos] = useState(mockTodos);
  const [showAddTodoModal, setShowAddTodoModal] = useState(false);
  const [newTodoText, setNewTodoText] = useState('');

  const toggleTodo = (id: string) => {
    setTodos(todos.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)));
  };

  const deleteTodo = (id: string) => {
    setTodos(todos.filter((t) => t.id !== id));
  };

  const handleAddPress = () => {
    if (activeTab === 'todos') {
      setShowAddTodoModal(true);
    } else {
      Alert.alert('Add Photo', 'Encrypted photo upload to The Vault is coming soon.');
    }
  };

  const handleSaveTodo = () => {
    const trimmed = newTodoText.trim();
    if (!trimmed) return;
    setTodos([{ id: `todo_${Date.now()}`, text: trimmed, completed: false }, ...todos]);
    setNewTodoText('');
    setShowAddTodoModal(false);
  };

  const renderGallery = () => (
    <FlatList
      key="vault-gallery-list"
      data={mockPhotos}
      keyExtractor={(item) => item.id}
      numColumns={2}
      columnWrapperStyle={styles.photoRow}
      contentContainerStyle={styles.galleryContainer}
      renderItem={({ item }) => (
        <View style={styles.photoContainer}>
          <Image source={{ uri: item.uri }} style={styles.photo} resizeMode="cover" />
        </View>
      )}
    />
  );

  const renderTodos = () => (
    <FlatList
      key="vault-todos-list"
      data={todos}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.todosContainer}
      renderItem={({ item }) => (
        <View style={styles.todoItem}>
          <TouchableOpacity
            style={styles.todoToggleArea}
            onPress={() => toggleTodo(item.id)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.completed }}
          >
            <View style={[styles.checkbox, item.completed && styles.checkboxCompleted]}>
              {item.completed && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text style={[styles.todoText, item.completed && styles.todoTextCompleted]}>
              {item.text}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.todoDeleteButton}
            onPress={() => deleteTodo(item.id)}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${item.text}`}
          >
            <Text style={styles.todoDeleteIcon}>✕</Text>
          </TouchableOpacity>
        </View>
      )}
    />
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>THE VAULT</Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'gallery' && styles.activeTab]}
          onPress={() => setActiveTab('gallery')}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'gallery' }}
        >
          <Text style={[styles.tabText, activeTab === 'gallery' && styles.activeTabText]}>
            Photos
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'todos' && styles.activeTab]}
          onPress={() => setActiveTab('todos')}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'todos' }}
        >
          <Text style={[styles.tabText, activeTab === 'todos' && styles.activeTabText]}>To-Do</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.contentArea}>
        {activeTab === 'gallery' ? renderGallery() : renderTodos()}
      </View>

      <TouchableOpacity
        style={[styles.floatingAction, { bottom: Math.max(insets.bottom, 16) + 12 }]}
        onPress={handleAddPress}
        accessibilityRole="button"
        accessibilityLabel={activeTab === 'todos' ? 'Add to-do item' : 'Add photo to vault'}
      >
        <Text style={styles.floatingActionIcon}>+</Text>
      </TouchableOpacity>

      <Modal
        visible={showAddTodoModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAddTodoModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>New To-Do</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="What needs to get done?"
              placeholderTextColor="#666666"
              value={newTodoText}
              onChangeText={setNewTodoText}
              autoFocus
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => {
                  setNewTodoText('');
                  setShowAddTodoModal(false);
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSaveButton, !newTodoText.trim() && { opacity: 0.5 }]}
                onPress={handleSaveTodo}
                disabled={!newTodoText.trim()}
              >
                <Text style={styles.modalSaveText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#0a0a0a',
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a1a',
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  backIcon: { color: '#008b8b', fontSize: 24 },
  headerTitle: { color: '#ffffff', fontSize: 16, fontWeight: 'bold', letterSpacing: 2 },
  placeholder: { width: 40, height: 40 },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#0a0a0a',
    padding: 8,
    gap: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 8,
  },
  activeTab: { backgroundColor: '#1a1a1a' },
  tabText: { color: '#666666', fontSize: 14, fontWeight: '600' },
  activeTabText: { color: '#008b8b' },
  contentArea: { flex: 1 },
  galleryContainer: {
    padding: PHOTO_GAP,
    paddingBottom: 96,
  },
  photoRow: {
    gap: PHOTO_GAP,
    marginBottom: PHOTO_GAP,
  },
  photoContainer: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    backgroundColor: '#1a1a1a',
    borderRadius: 8,
    overflow: 'hidden',
  },
  photo: { width: '100%', height: '100%' },
  todosContainer: { padding: 16, paddingBottom: 96 },
  todoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0a0a0a',
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1a1a1a',
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 12,
  },
  todoToggleArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#666666',
    marginRight: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxCompleted: {
    backgroundColor: '#008b8b',
    borderColor: '#008b8b',
  },
  checkmark: { color: '#ffffff', fontSize: 14, fontWeight: 'bold' },
  todoText: { color: '#ffffff', fontSize: 16, flex: 1 },
  todoTextCompleted: { color: '#666666', textDecorationLine: 'line-through' },
  todoDeleteButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todoDeleteIcon: {
    color: '#666666',
    fontSize: 16,
  },
  floatingAction: {
    position: 'absolute',
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#008b8b',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  floatingActionIcon: { color: '#ffffff', fontSize: 28, fontWeight: '300' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#121212',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#333333',
  },
  modalTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  modalInput: {
    backgroundColor: '#1a1a1a',
    color: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#333333',
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  modalCancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  modalCancelText: {
    color: '#888888',
    fontSize: 15,
    fontWeight: '600',
  },
  modalSaveButton: {
    backgroundColor: '#008b8b',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  modalSaveText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
