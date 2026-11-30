import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import React, { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { Esp32Node, IoTConnectionMode } from '@/types/office';
import { showAlert } from '@/utils/alert';
import { StatusBadge } from './badge';
import { Card } from './card';

const MODE_OPTIONS: { id: IoTConnectionMode; label: string; desc: string }[] = [
  { id: 'simulation', label: 'Mô phỏng', desc: 'Tự sinh dữ liệu DHT22, MQ-135, PIR' },
  { id: 'http', label: 'Wi-Fi HTTP', desc: 'Gọi REST GET /api/status trực tiếp' },
  { id: 'websocket', label: 'WebSocket', desc: 'Stream JSON thời gian thực ws://IP:81' },
];

const SENSOR_PRESETS = ['DHT22', 'MQ-135', 'BH1750', 'PIR HC-SR501', 'PZEM-004T', 'RC522 RFID'];

export function Esp32Panel() {
  const {
    state,
    palette,
    telemetryLogs,
    setConnectionMode,
    setPollingIntervalSec,
    testEsp32Node,
    syncAllEsp32Nodes,
    updateEsp32Node,
    addEsp32Node,
    toggleAutomationRule,
    simulateSensorSpike,
    clearTelemetryLogs,
    triggerHaptic,
  } = useOffice();

  const [testingNodeId, setTestingNodeId] = useState<string | null>(null);
  const [editingNode, setEditingNode] = useState<Esp32Node | null>(null);
  const [editIp, setEditIp] = useState('');
  const [editHttpPort, setEditHttpPort] = useState('80');
  const [editWsPort, setEditWsPort] = useState('81');
  const [editPath, setEditPath] = useState('/api/status');

  const [addVisible, setAddVisible] = useState(false);
  const [newName, setNewName] = useState('ESP32-ROOM-02');
  const [newBoard, setNewBoard] = useState('ESP32-WROOM-32');
  const [newIp, setNewIp] = useState('192.168.1.102');
  const [newSensors, setNewSensors] = useState<string[]>(['DHT22', 'PIR HC-SR501']);

  const handleTestNode = async (node: Esp32Node) => {
    setTestingNodeId(node.id);
    const res = await testEsp32Node(node.id);
    setTestingNodeId(null);
    showAlert(
      res.ok ? 'Kết nối ESP32 thành công' : 'Không kết nối được ESP32',
      res.ok
        ? `${res.message}\nEndpoint: http://${node.ipAddress}:${node.httpPort}${node.endpointPath}`
        : `${res.message}\n\nLưu ý: Đảm bảo điện thoại/web và ESP32 dùng chung Wi-Fi, đã nạp firmware và nhập đúng IP LAN.`
    );
  };

  const openEditModal = (node: Esp32Node) => {
    triggerHaptic('light');
    setEditingNode(node);
    setEditIp(node.ipAddress);
    setEditHttpPort(String(node.httpPort));
    setEditWsPort(String(node.wsPort));
    setEditPath(node.endpointPath);
  };

  const applyVirtualHostPreset = () => {
    triggerHaptic('light');
    let hostIp = '127.0.0.1';
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.location?.hostname) {
        hostIp = window.location.hostname;
      }
    } else {
      const hostUri = Constants.expoConfig?.hostUri;
      if (hostUri) {
        hostIp = hostUri.split(':')[0];
      }
    }
    setEditIp(hostIp);
    setEditHttpPort('8090');
    setEditPath('/api/status');
  };

  const handleSaveEdit = () => {
    if (!editingNode) return;
    if (!editIp.trim()) {
      showAlert('Thiếu IP', 'Vui lòng nhập địa chỉ IP hoặc domain của ESP32.');
      return;
    }
    updateEsp32Node(editingNode.id, {
      ipAddress: editIp.trim(),
      httpPort: Number(editHttpPort) || 80,
      wsPort: Number(editWsPort) || 81,
      endpointPath: editPath.trim() || '/api/status',
    });
    setEditingNode(null);
  };

  const toggleSensorPick = (s: string) => {
    setNewSensors((prev) =>
      prev.includes(s) ? prev.filter((item) => item !== s) : [...prev, s]
    );
  };

  const handleCreateNode = () => {
    if (!newName.trim() || !newIp.trim()) {
      showAlert('Thiếu thông tin', 'Vui lòng nhập tên Node và địa chỉ IP ESP32.');
      return;
    }
    addEsp32Node({
      name: newName,
      boardModel: newBoard,
      zoneId: state.zones[0]?.id ?? 'room-main',
      ipAddress: newIp,
      httpPort: 80,
      wsPort: 81,
      sensors: newSensors,
    });
    setAddVisible(false);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      {/* Connection Mode Card */}
      <Card style={styles.sectionCard}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Giao thức kết nối ESP32
            </Text>
            <Text style={[styles.subText, { color: palette.textMuted }]}>
              {MODE_OPTIONS.find((m) => m.id === state.connectionMode)?.desc}
            </Text>
          </View>
          <StatusBadge
            label={
              state.connectionMode === 'simulation'
                ? 'DEMO'
                : state.connectionMode === 'http'
                  ? 'LAN HTTP'
                  : 'WS LIVE'
            }
            tone={state.connectionMode === 'simulation' ? 'primary' : 'success'}
          />
        </View>

        <View style={styles.modeRow}>
          {MODE_OPTIONS.map((opt) => {
            const active = state.connectionMode === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setConnectionMode(opt.id)}
                style={[
                  styles.modeBtn,
                  {
                    backgroundColor: active ? palette.primary : palette.surfaceMuted,
                  },
                ]}>
                <Text
                  style={[
                    styles.modeBtnText,
                    { color: active ? '#FFFFFF' : palette.textSecondary },
                  ]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.rowBetween}>
          <Text style={[styles.smallLabel, { color: palette.textSecondary }]}>
            Chu kỳ đọc cảm biến: {state.pollingIntervalSec}s
          </Text>
          <View style={styles.intervalRow}>
            {[2, 4, 10].map((sec) => {
              const active = state.pollingIntervalSec === sec;
              return (
                <Pressable
                  key={sec}
                  onPress={() => setPollingIntervalSec(sec)}
                  style={[
                    styles.intervalChip,
                    {
                      backgroundColor: active ? palette.primarySoft : palette.surfaceMuted,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.intervalText,
                      { color: active ? palette.primary : palette.textSecondary },
                    ]}>
                    {sec}s
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={syncAllEsp32Nodes}
              style={[styles.syncBtn, { backgroundColor: palette.cyanSoft }]}>
              <Ionicons name="sync-outline" size={14} color={palette.cyan} />
              <Text style={[styles.syncText, { color: palette.cyan }]}>Đồng bộ</Text>
            </Pressable>
          </View>
        </View>
      </Card>

      {/* ESP32 Nodes List */}
      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Các bo mạch ESP32 ({state.esp32Nodes.length})
        </Text>
        <Pressable
          onPress={() => setAddVisible(true)}
          style={[styles.smallAddBtn, { backgroundColor: palette.primarySoft }]}>
          <Ionicons name="add" size={15} color={palette.primary} />
          <Text style={[styles.smallAddText, { color: palette.primary }]}>Thêm ESP32</Text>
        </Pressable>
      </View>

      {state.esp32Nodes.map((node) => {
        const isOnline = node.status === 'online';
        const isBusy = testingNodeId === node.id;

        return (
          <Card key={node.id} style={styles.nodeCard}>
            <View style={styles.rowBetween}>
              <View style={styles.nodeTitleWrap}>
                <View
                  style={[
                    styles.boardIcon,
                    {
                      backgroundColor: isOnline
                        ? palette.successSoft
                        : palette.dangerSoft,
                    },
                  ]}>
                  <Ionicons
                    name="hardware-chip"
                    size={20}
                    color={isOnline ? palette.success : palette.danger}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.nodeName, { color: palette.text }]}>
                    {node.name}
                  </Text>
                  <Text style={[styles.nodeSub, { color: palette.textMuted }]}>
                    {node.boardModel} • {node.zoneName}
                  </Text>
                </View>
              </View>
              <StatusBadge
                label={
                  node.status === 'online'
                    ? `Online (${node.rssiDbm} dBm)`
                    : node.status === 'connecting'
                      ? 'Đang kết nối'
                      : 'Offline'
                }
                tone={
                  node.status === 'online'
                    ? 'success'
                    : node.status === 'connecting'
                      ? 'warning'
                      : 'danger'
                }
              />
            </View>

            <View
              style={[
                styles.endpointBox,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}>
              <Text style={[styles.endpointText, { color: palette.textSecondary }]}>
                HTTP: http://{node.ipAddress}:{node.httpPort}
                {node.endpointPath}  |  WS: :{node.wsPort}
              </Text>
              <Text style={[styles.syncTime, { color: palette.textMuted }]}>
                Cập nhật: {node.lastSync} • FW {node.firmwareVersion}
              </Text>
              {node.lastError && state.connectionMode !== 'simulation' ? (
                <Text style={[styles.errorLine, { color: palette.danger }]}>
                  Lỗi gần nhất: {node.lastError}
                </Text>
              ) : null}
            </View>

            {/* Sensor Readings Grid */}
            <View style={styles.readingsGrid}>
              <View style={[styles.readingCell, { backgroundColor: palette.surfaceMuted }]}>
                <Text style={[styles.readingVal, { color: palette.warning }]}>
                  {node.latestReading.temperature}°C
                </Text>
                <Text style={[styles.readingLbl, { color: palette.textMuted }]}>DHT22</Text>
              </View>
              <View style={[styles.readingCell, { backgroundColor: palette.surfaceMuted }]}>
                <Text style={[styles.readingVal, { color: palette.cyan }]}>
                  {node.latestReading.humidity}%
                </Text>
                <Text style={[styles.readingLbl, { color: palette.textMuted }]}>Độ ẩm</Text>
              </View>
              <View style={[styles.readingCell, { backgroundColor: palette.surfaceMuted }]}>
                <Text style={[styles.readingVal, { color: palette.success }]}>
                  {node.latestReading.co2Ppm}
                </Text>
                <Text style={[styles.readingLbl, { color: palette.textMuted }]}>CO₂ ppm</Text>
              </View>
              <View style={[styles.readingCell, { backgroundColor: palette.surfaceMuted }]}>
                <Text style={[styles.readingVal, { color: palette.purple }]}>
                  {node.latestReading.lux}
                </Text>
                <Text style={[styles.readingLbl, { color: palette.textMuted }]}>BH1750 Lux</Text>
              </View>
            </View>

            <View style={styles.sensorTagsRow}>
              <View
                style={[
                  styles.motionTag,
                  {
                    backgroundColor: node.latestReading.motionDetected
                      ? palette.successSoft
                      : palette.surfaceMuted,
                  },
                ]}>
                <Ionicons
                  name="walk-outline"
                  size={13}
                  color={
                    node.latestReading.motionDetected
                      ? palette.success
                      : palette.textMuted
                  }
                />
                <Text
                  style={[
                    styles.motionTagText,
                    {
                      color: node.latestReading.motionDetected
                        ? palette.success
                        : palette.textMuted,
                    },
                  ]}>
                  PIR: {node.latestReading.motionDetected ? 'Có người' : 'Trống'}
                </Text>
              </View>

              {node.sensors.map((sensor) => (
                <View
                  key={sensor}
                  style={[styles.sensorChip, { backgroundColor: palette.surfaceMuted }]}>
                  <Text style={[styles.sensorChipText, { color: palette.textSecondary }]}>
                    {sensor}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.nodeActions}>
              <Pressable
                onPress={() => openEditModal(node)}
                style={[styles.nodeBtnGhost, { backgroundColor: palette.surfaceMuted }]}>
                <Ionicons name="settings-outline" size={15} color={palette.text} />
                <Text style={[styles.nodeBtnGhostText, { color: palette.text }]}>
                  Cấu hình IP
                </Text>
              </Pressable>

              <Pressable
                disabled={isBusy}
                onPress={() => handleTestNode(node)}
                style={[styles.nodeBtnPrimary, { backgroundColor: palette.primary }]}>
                <Ionicons name="pulse-outline" size={15} color="#FFFFFF" />
                <Text style={styles.nodeBtnPrimaryText}>
                  {isBusy ? 'Đang kiểm tra...' : 'Ping / Test HTTP'}
                </Text>
              </Pressable>
            </View>
          </Card>
        );
      })}

      {/* Hardware Automation Rules */}
      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Luật tự động hóa Cảm biến → GPIO
        </Text>
      </View>

      <Card style={styles.sectionCard}>
        <Text style={[styles.subText, { color: palette.textMuted }]}>
          Mô phỏng nhanh dữ liệu cảm biến vượt ngưỡng để kiểm tra phản hồi phần cứng:
        </Text>
        <View style={styles.spikeRow}>
          <Pressable
            onPress={() => simulateSensorSpike('heat')}
            style={[styles.spikeBtn, { backgroundColor: palette.warningSoft }]}>
            <Text style={[styles.spikeText, { color: palette.warning }]}>
              Nóng 30.4°C
            </Text>
          </Pressable>
          <Pressable
            onPress={() => simulateSensorSpike('co2')}
            style={[styles.spikeBtn, { backgroundColor: palette.dangerSoft }]}>
            <Text style={[styles.spikeText, { color: palette.danger }]}>
              CO₂ 1180ppm
            </Text>
          </Pressable>
          <Pressable
            onPress={() => simulateSensorSpike('empty')}
            style={[styles.spikeBtn, { backgroundColor: palette.purpleSoft }]}>
            <Text style={[styles.spikeText, { color: palette.purple }]}>
              PIR = 0
            </Text>
          </Pressable>
          <Pressable
            onPress={() => simulateSensorSpike('normal')}
            style={[styles.spikeBtn, { backgroundColor: palette.successSoft }]}>
            <Text style={[styles.spikeText, { color: palette.success }]}>
              Bình thường
            </Text>
          </Pressable>
        </View>

        {state.automationRules.map((rule) => (
          <View
            key={rule.id}
            style={[styles.ruleRow, { borderTopColor: palette.border }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.ruleTitle, { color: palette.text }]}>{rule.name}</Text>
              <Text style={[styles.ruleDesc, { color: palette.textSecondary }]}>
                {rule.triggerSummary} → {rule.actionSummary}
              </Text>
              {rule.lastTriggered && (
                <Text style={[styles.ruleTriggered, { color: palette.success }]}>
                  Kích hoạt gần nhất lúc {rule.lastTriggered}
                </Text>
              )}
            </View>
            <Switch
              value={rule.enabled}
              onValueChange={() => toggleAutomationRule(rule.id)}
              trackColor={{ false: palette.border, true: `${palette.primary}90` }}
              thumbColor={rule.enabled ? palette.primary : palette.surface}
            />
          </View>
        ))}
      </Card>

      {/* Live Telemetry Console */}
      <Card style={styles.sectionCard}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Log giao tiếp ESP32 (RX / TX)
          </Text>
          <Pressable onPress={clearTelemetryLogs}>
            <Text style={[styles.clearLogText, { color: palette.primary }]}>Xóa log</Text>
          </Pressable>
        </View>

        <View style={[styles.consoleBox, { backgroundColor: '#0B1220' }]}>
          {telemetryLogs.length === 0 ? (
            <Text style={styles.consoleEmpty}>Chưa có gói tin nào...</Text>
          ) : (
            telemetryLogs.slice(0, 8).map((log) => (
              <Text key={log.id} style={styles.consoleLine}>
                <Text style={{ color: '#94A3B8' }}>[{log.timestamp}] </Text>
                <Text
                  style={{
                    color:
                      log.direction === 'RX'
                        ? '#34D399'
                        : log.direction === 'TX'
                          ? '#60A5FA'
                          : '#FBBF24',
                    fontWeight: '700',
                  }}>
                  {log.direction}
                </Text>
                <Text style={{ color: '#CBD5E1' }}> {log.nodeName}: </Text>
                <Text style={{ color: '#F8FAFC' }}>{log.message}</Text>
              </Text>
            ))
          )}
        </View>
      </Card>

      {/* Edit Node Modal */}
      <Modal
        visible={Boolean(editingNode)}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingNode(null)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setEditingNode(null)} />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Cấu hình {editingNode?.name}
              </Text>
              <Pressable onPress={() => setEditingNode(null)}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                Địa chỉ IP LAN hoặc Host
              </Text>
              <TextInput
                value={editIp}
                onChangeText={setEditIp}
                placeholder="192.168.1.101"
                placeholderTextColor={palette.textMuted}
                autoCapitalize="none"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.surfaceMuted,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
            </View>

            <View style={styles.dualRow}>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  Cổng HTTP
                </Text>
                <TextInput
                  value={editHttpPort}
                  onChangeText={setEditHttpPort}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  Cổng WebSocket
                </Text>
                <TextInput
                  value={editWsPort}
                  onChangeText={setEditWsPort}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                Đường dẫn API JSON
              </Text>
              <TextInput
                value={editPath}
                onChangeText={setEditPath}
                autoCapitalize="none"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.surfaceMuted,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
            </View>

            <Pressable
              onPress={applyVirtualHostPreset}
              style={[styles.presetBtn, { backgroundColor: palette.cyanSoft }]}>
              <Ionicons name="laptop-outline" size={16} color={palette.cyan} />
              <Text style={[styles.presetBtnText, { color: palette.cyan }]}>
                Điền nhanh IP máy tính Virtual ESP32 (:8090)
              </Text>
            </Pressable>

            <Pressable
              onPress={handleSaveEdit}
              style={[styles.submitBtn, { backgroundColor: palette.primary }]}>
              <Text style={styles.submitText}>Lưu cấu hình ESP32</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Add Node Modal */}
      <Modal
        visible={addVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setAddVisible(false)} />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Thêm bo mạch ESP32 mới
              </Text>
              <Pressable onPress={() => setAddVisible(false)}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>

            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Tên Node (VD: ESP32-NODE-04)"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />

            <View style={styles.dualRow}>
              <TextInput
                value={newBoard}
                onChangeText={setNewBoard}
                placeholder="ESP32-WROOM-32"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: palette.surfaceMuted,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
              <TextInput
                value={newIp}
                onChangeText={setNewIp}
                placeholder="192.168.1.104"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: palette.surfaceMuted,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                Cảm biến gắn trên mạch
              </Text>
              <View style={styles.wrapRow}>
                {SENSOR_PRESETS.map((s) => {
                  const active = newSensors.includes(s);
                  return (
                    <Pressable
                      key={s}
                      onPress={() => toggleSensorPick(s)}
                      style={[
                        styles.pickChip,
                        {
                          backgroundColor: active
                            ? palette.successSoft
                            : palette.surfaceMuted,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.pickChipText,
                          { color: active ? palette.success : palette.textSecondary },
                        ]}>
                        {s}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Pressable
              onPress={handleCreateNode}
              style={[styles.submitBtn, { backgroundColor: palette.primary }]}>
              <Text style={styles.submitText}>Đăng ký Node ESP32</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.md,
    paddingBottom: 28,
  },
  sectionCard: {
    gap: OfficeSpacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  subText: {
    fontSize: 12,
    marginTop: 2,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  smallLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  intervalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  intervalChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: OfficeRadius.sm,
  },
  intervalText: {
    fontSize: 12,
    fontWeight: '700',
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: OfficeRadius.sm,
  },
  syncText: {
    fontSize: 12,
    fontWeight: '700',
  },
  smallAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: OfficeRadius.full,
  },
  smallAddText: {
    fontSize: 12,
    fontWeight: '700',
  },
  nodeCard: {
    gap: OfficeSpacing.md,
  },
  nodeTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  boardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeName: {
    fontSize: 15,
    fontWeight: '800',
  },
  nodeSub: {
    fontSize: 12,
  },
  endpointBox: {
    padding: 10,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
    gap: 3,
  },
  endpointText: {
    fontSize: 12,
    fontWeight: '600',
  },
  syncTime: {
    fontSize: 11,
  },
  errorLine: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  readingsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  readingCell: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
    gap: 2,
  },
  readingVal: {
    fontSize: 14,
    fontWeight: '800',
  },
  readingLbl: {
    fontSize: 10,
    fontWeight: '600',
  },
  sensorTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  motionTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: OfficeRadius.sm,
  },
  motionTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sensorChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: OfficeRadius.sm,
  },
  sensorChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  nodeActions: {
    flexDirection: 'row',
    gap: 8,
  },
  nodeBtnGhost: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: OfficeRadius.md,
  },
  nodeBtnGhostText: {
    fontSize: 12,
    fontWeight: '700',
  },
  nodeBtnPrimary: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: OfficeRadius.md,
  },
  nodeBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  spikeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  spikeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: OfficeRadius.sm,
  },
  spikeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
    paddingTop: OfficeSpacing.md,
  },
  ruleTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  ruleDesc: {
    fontSize: 12,
  },
  ruleTriggered: {
    fontSize: 11,
    fontWeight: '700',
  },
  clearLogText: {
    fontSize: 12,
    fontWeight: '700',
  },
  consoleBox: {
    borderRadius: OfficeRadius.md,
    padding: 12,
    gap: 6,
  },
  consoleEmpty: {
    color: '#94A3B8',
    fontSize: 12,
  },
  consoleLine: {
    fontSize: 11,
    lineHeight: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: OfficeRadius.xl,
    borderTopRightRadius: OfficeRadius.xl,
    borderWidth: 1,
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    height: 44,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  dualRow: {
    flexDirection: 'row',
    gap: 10,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pickChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: OfficeRadius.sm,
  },
  pickChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  submitBtn: {
    height: 48,
    borderRadius: OfficeRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  presetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: OfficeRadius.md,
  },
  presetBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
