import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Paper } from "@/components/ui/paper";
import { Spinner } from "@/components/ui/spinner";
import { checkRoom, resetRoom, startRoom } from "@/lib/requests";
import { useConnectionState } from "@/lib/store";
import { LogoutSquare02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import useWebSocket, { ReadyState } from "react-use-websocket";
import useSWRMutation from "swr/mutation";
import useSWR from "swr";
import { Nigiri } from "./components/Nigiri";
import results from "@/assets/results.webp";
import { cn } from "cn";
import { useState, type ComponentProps, type PropsWithChildren } from "react";

const useRoomCode = () => {
  const { slug } = useParams<{ slug: string }>();
  if (!slug) return "";
  return slug.split("-").join(" ").toUpperCase();
};

const ResetButton = () => {
  const slug = useParams<{ slug: string }>().slug ?? "";
  const { trigger, isMutating } = useSWRMutation(
    `/rooms/${slug}/reset`,
    (_: string, { arg }: { arg: { slug: string } }) => resetRoom(arg.slug),
  );
  return (
    <Button className="flex-1" size="xl" disabled={isMutating} onClick={() => trigger({ slug })}>
      Rematch
    </Button>
  );
};

const LeaveRoomButton = () => {
  const navigate = useNavigate();
  return (
    <Button className="flex-1" size="xl" onClick={() => navigate("/")} variant="destructive">
      Quit
    </Button>
  );
};

const GameResults = () => {
  const isOver = useConnectionState((s) => s.room.timeRemaining === 0);
  const players = useConnectionState((s) => s.room.subscribers);
  const items = useConnectionState((s) => s.room.items);
  const tally = items.reduce((acc, curr) => {
    const currentCount = acc.get(curr.ownerId) ?? 0;
    acc.set(curr.ownerId, currentCount + 1);
    return acc;
  }, new Map<string, number>());
  const playerScores = players
    .map((p) => ({
      id: p.id,
      name: p.name,
      score: tally.get(p.id) ?? 0,
    }))
    .sort((a, b) => b.score - a.score);

  return (
    <Dialog open={isOver}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="relative">
            <img src={results} alt="results" className="absolute bottom-full" />
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col rounded-md border border-primary-foreground overflow-hidden">
          <div className="flex justify-between py-2 px-3 text-white bg-primary-foreground">
            <span>Player</span>
            <span>Score</span>
          </div>
          {playerScores.map(({ id, name, score }) => (
            <div
              className="flex justify-between py-2 px-4 odd:bg-fuchsia-200 even:bg-fuchsia-100"
              key={id}
            >
              <span>{name}</span>
              <span>{score}</span>
            </div>
          ))}
        </div>
        <div className="flex gap-4">
          <ResetButton />
          <LeaveRoomButton />
        </div>
      </DialogContent>
    </Dialog>
  );
};

const RoomCode = () => {
  const timeRemaining = useConnectionState((s) => s.room.timeRemaining);
  const isInProgress = timeRemaining > 0;
  const navigate = useNavigate();
  const roomCode = useRoomCode();

  if (!roomCode) return <></>;

  return (
    <div className="absolute w-full flex justify-between items-center">
      <AlertDialog>
        <AlertDialogTrigger
          render={
            <Button variant="ghost">
              <HugeiconsIcon icon={LogoutSquare02Icon} />
              Leave
            </Button>
          }
        />
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to leave the room?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row justify-end">
            <AlertDialogCancel variant="default" size="lg">
              Stay
            </AlertDialogCancel>
            <AlertDialogAction size="lg" variant="destructive" onClick={() => navigate("/")}>
              Leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {isInProgress && (
        <div className="flex items-center my-2 mr-4 border border-amber-900 rounded-sm bg-white overflow-hidden">
          <span className="text-sm text-white bg-amber-900 px-2 py-1">Room Code</span>
          <span className="font-mono text-sm text-amber-800 px-2">{roomCode}</span>
        </div>
      )}
    </div>
  );
};

const StartButton = ({ className, disabled, ...props }: ComponentProps<typeof Button>) => {
  const { slug } = useParams<{ slug: string }>();
  const { trigger, isMutating, data } = useSWRMutation(`/rooms/${slug}`, () =>
    startRoom(slug ?? ""),
  );

  const handleStart = () => {
    trigger();
  };

  return (
    <Button
      className={cn("w-full", className)}
      size="xl"
      onClick={handleStart}
      disabled={isMutating || !!data || disabled}
      {...props}
    >
      {isMutating ? <Spinner /> : "Start"}
    </Button>
  );
};

const TimeRemaining = ({ time }: { time: number }) => {
  const pad = (input: number) => input.toString().padStart(2, "0");
  const seconds = Math.floor(time / 1000) % 60;
  const minutes = Math.floor(time / (1000 * 60)) % 60;
  const millis = (Math.floor(time / 100) * 10) % 100;
  return (
    <Paper
      className={cn(
        "font-mono text-xl text-center text-amber-900 border-amber-900 z-20",
        minutes < 1 && seconds <= 5 ? "text-destructive" : "",
      )}
    >{`${pad(minutes)}:${pad(seconds)}:${pad(millis)}`}</Paper>
  );
};

const Actions = () => {
  const timeRemaining = useConnectionState((s) => s.room.timeRemaining);
  const playerCount = useConnectionState((s) => s.room.subscribers.length);
  const isWaitingForPlayers = playerCount < 2;
  const isPendingStart = timeRemaining === -1;
  const isOver = timeRemaining === 0;
  const roomCode = useRoomCode();

  if (isPendingStart) {
    return (
      <Paper className="max-w-lg w-[min(100%-2rem,800px)] mx-auto absolute left-0 right-0 bottom-3 flex flex-col gap-2 sm:gap-4">
        <Nigiri />
        <p className="text-center mt-1">Invite other players with this code:</p>
        <p className="font-mono text-center bg-white py-1.5 sm:py-3 rounded-lg border border-orange-300">
          {roomCode}
        </p>
        {isWaitingForPlayers ? (
          <p className="italic text-center opacity-60">Waiting for others to join...</p>
        ) : null}
        <StartButton disabled={isWaitingForPlayers} />
      </Paper>
    );
  } else if (!isOver) {
    return (
      <div className="absolute pointer-events-none top-1/6 left-1/2 -translate-x-1/2">
        <TimeRemaining time={timeRemaining} />
        <p className="px-2 rounded-sm text-center mt-2 text-fuchsia-100 bg-fuchsia-500/50 animate-bounce">
          Find the soy sauce!
        </p>
      </div>
    );
  } else {
    return <></>;
  }
};

const Connection = ({ children }: PropsWithChildren) => {
  const { slug } = useParams<{ slug: string }>();
  const nickname = useSearchParams()[0].get("name") ?? "";
  const setId = useConnectionState((s) => s.setId);
  const setRoomState = useConnectionState((s) => s.setRoomState);
  const reset = useConnectionState((s) => s.reset);
  const [error, setError] = useState("");

  const check = useSWR(`${slug}-${nickname}`, () => checkRoom(slug ?? "", nickname));

  const { readyState } = useWebSocket(`${import.meta.env.VITE_API_URL}/rooms/${slug}`, {
    queryParams: { name: nickname },
    onClose: () => {
      setError("Connection lost unexpectedly.");
      reset();
    },
    onError(event) {
      console.warn(event);
      setError("Unable to join room.");
    },
    onMessage(event) {
      try {
        const message = JSON.parse(event.data);
        if ("id" in message) {
          setId(message.id);
        } else {
          setRoomState(message);
        }
      } catch (error) {
        console.error(error);
      }
    },
  });
  const isAttemptingConnection =
    readyState === ReadyState.UNINSTANTIATED || readyState === ReadyState.CONNECTING;

  return <>{children}</>;

  if (isAttemptingConnection) {
    return (
      <Spinner className="absolute top-0 bottom-0 my-auto left-0 right-0 mx-auto size-10 text-fuchsia-100" />
    );
  } else if (error || check.error) {
    const message =
      check.error && "body" in check.error && typeof check.error.body === "string"
        ? check.error.body
        : error || "An error occurred";
    return (
      <div className="absolute bottom-20 left-1/2 -translate-x-1/2 flex flex-col gap-6 bg-red-200 rounded-xl p-6 border border-red-800">
        <span className="text-center">Error:</span>
        <span className="text-center font-mono text-red-800">{message}</span>
        <Link
          to="/"
          className={cn(buttonVariants({ size: "xl" }), "border-2 border-primary-foreground")}
        >
          Return Home
        </Link>
      </div>
    );
  }
  return <>{children}</>;
};

function GameRoom() {
  return (
    <>
      <RoomCode />
      <Connection>
        <Actions />
        <GameResults />
      </Connection>
    </>
  );
}

export default GameRoom;
