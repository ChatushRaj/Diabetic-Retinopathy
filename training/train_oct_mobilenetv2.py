# Diabetic retinopathy / retinal disease classification from OCT scans
# MobileNetV2 (ImageNet) fine-tuned on the Kermany OCT2017 dataset (CNV, DME, DRUSEN, NORMAL).
# Run on Kaggle with the dataset "paultimothymooney/kermany2018" attached and a GPU accelerator.
import glob, json, os, time
import numpy as np
import tensorflow as tf
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.metrics import classification_report, confusion_matrix, f1_score, roc_auc_score

SEED = 42
IMG = 224
BATCH = 64
HEAD_EPOCHS = 3
FT_EPOCHS = 7
OUT = "/kaggle/working"
tf.keras.utils.set_random_seed(SEED)

hits = [p for p in glob.glob("/kaggle/input/**/OCT2017*/train", recursive=True)]
print("Found:", hits)
ROOT = os.path.dirname(sorted(hits, key=len)[0])
TRAIN_DIR, TEST_DIR = os.path.join(ROOT, "train"), os.path.join(ROOT, "test")
CLASSES = ["CNV", "DME", "DRUSEN", "NORMAL"]
print("GPU:", tf.config.list_physical_devices("GPU"))

def ds(directory, subset=None, shuffle=True):
    return tf.keras.utils.image_dataset_from_directory(
        directory, labels="inferred", label_mode="int", class_names=CLASSES,
        color_mode="rgb", image_size=(IMG, IMG), batch_size=BATCH, shuffle=shuffle,
        seed=SEED, validation_split=0.1 if subset else None, subset=subset)

train_ds = ds(TRAIN_DIR, "training")
val_ds = ds(TRAIN_DIR, "validation")
test_ds = ds(TEST_DIR, shuffle=False)

counts = np.array([len(glob.glob(os.path.join(TRAIN_DIR, c, "*"))) for c in CLASSES])
class_weight = {i: float(counts.sum() / (len(CLASSES) * n)) for i, n in enumerate(counts)}
print("Train counts:", dict(zip(CLASSES, counts.tolist())), "class weights:", class_weight)

augment = tf.keras.Sequential([
    tf.keras.layers.RandomFlip("horizontal"),
    tf.keras.layers.RandomRotation(0.03),
    tf.keras.layers.RandomZoom(0.08),
    tf.keras.layers.RandomContrast(0.1),
], name="augment")
AUTO = tf.data.AUTOTUNE
train_ds = train_ds.map(lambda x, y: (augment(x, training=True), y), num_parallel_calls=AUTO).prefetch(AUTO)
val_ds, test_ds = val_ds.prefetch(AUTO), test_ds.prefetch(AUTO)

base = tf.keras.applications.MobileNetV2(input_shape=(IMG, IMG, 3), include_top=False, weights="imagenet")
inputs = tf.keras.Input((IMG, IMG, 3), name="image")  # raw pixels 0..255
x = tf.keras.applications.mobilenet_v2.preprocess_input(inputs)
x = base(x, training=False)
x = tf.keras.layers.GlobalAveragePooling2D()(x)
x = tf.keras.layers.Dropout(0.3)(x)
outputs = tf.keras.layers.Dense(len(CLASSES), activation="softmax", name="probs")(x)
model = tf.keras.Model(inputs, outputs, name="oct_mobilenetv2")

best_path = os.path.join(OUT, "oct_mobilenetv2.keras")
ckpt = tf.keras.callbacks.ModelCheckpoint(best_path, monitor="val_accuracy", save_best_only=True, verbose=1)
history = {"loss": [], "accuracy": [], "val_loss": [], "val_accuracy": []}
def run(epochs, lr):
    model.compile(optimizer=tf.keras.optimizers.Adam(lr),
                  loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    h = model.fit(train_ds, validation_data=val_ds, epochs=epochs, class_weight=class_weight,
                  callbacks=[ckpt, tf.keras.callbacks.ReduceLROnPlateau(factor=0.5, patience=1, verbose=1)], verbose=2)
    for k in history: history[k] += h.history[k]

t0 = time.time()
base.trainable = False
run(HEAD_EPOCHS, 1e-3)
base.trainable = True
for layer in base.layers[:100]:
    layer.trainable = False
run(FT_EPOCHS, 1e-4)
print(f"Training time: {(time.time()-t0)/60:.1f} min")

model = tf.keras.models.load_model(best_path)
probs = model.predict(test_ds, verbose=0)
y_true = np.concatenate([y.numpy() for _, y in test_ds])
y_pred = probs.argmax(1)
acc = float((y_pred == y_true).mean())
cm = confusion_matrix(y_true, y_pred)
report = classification_report(y_true, y_pred, target_names=CLASSES, digits=4)
auc = {c: float(roc_auc_score((y_true == i).astype(int), probs[:, i])) for i, c in enumerate(CLASSES)}
print(f"\nFINAL TEST ACCURACY : {acc*100:.2f}%")
print(report)
print("Confusion matrix:\n", cm)
print("ROC AUC:", auc)

model.save(os.path.join(OUT, "oct_mobilenetv2.h5"))
json.dump({
    "dataset": "Kermany OCT2017 (Kaggle paultimothymooney/kermany2018)",
    "model": "MobileNetV2 (ImageNet), head 3 epochs + fine-tune top layers 7 epochs",
    "classes": CLASSES, "train_counts": counts.tolist(), "test_images": int(len(y_true)),
    "test_accuracy": acc, "macro_f1": float(f1_score(y_true, y_pred, average="macro")),
    "roc_auc": auc, "confusion_matrix": cm.tolist(), "history": history, "seed": SEED,
}, open(os.path.join(OUT, "results.json"), "w"), indent=2)

fig, ax = plt.subplots(1, 3, figsize=(17, 4.8))
ep = range(1, len(history["loss"]) + 1)
ax[0].plot(ep, history["loss"], label="train"); ax[0].plot(ep, history["val_loss"], label="validation")
ax[0].set_title("Loss"); ax[0].set_xlabel("Epoch"); ax[0].legend()
ax[1].plot(ep, history["accuracy"], label="train"); ax[1].plot(ep, history["val_accuracy"], label="validation")
ax[1].set_title("Accuracy"); ax[1].set_xlabel("Epoch"); ax[1].legend()
ax[2].imshow(cm, cmap="Blues")
ax[2].set_xticks(range(4), CLASSES); ax[2].set_yticks(range(4), CLASSES)
for i in range(4):
    for j in range(4):
        ax[2].text(j, i, cm[i, j], ha="center", va="center", color="white" if cm[i, j] > cm.max() / 2 else "black")
ax[2].set_title(f"Test confusion matrix — {acc*100:.2f}%"); ax[2].set_xlabel("Predicted"); ax[2].set_ylabel("True")
plt.tight_layout(); plt.savefig(os.path.join(OUT, "training_results.png"), dpi=130)
print("Saved:", os.listdir(OUT))
